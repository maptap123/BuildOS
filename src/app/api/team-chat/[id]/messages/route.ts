import { after } from 'next/server'
import { findMentions } from '@/lib/teamChat/mentions'
import { chatMember, chatMembers, presentMessages, pushChatMessage, PHOTO_BUCKET, MESSAGE_FIELDS, type MessageRow } from '@/lib/teamChat/server'
import { fixerTrigger } from '@/lib/teamChat/triggers'
import { MAX_BODY, UUID } from '@/lib/teamChat/types'

export const maxDuration = 30

const MAX_PHOTO_BYTES = 4_000_000
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
// Long enough for someone in the chat to answer before Fixer chimes in.
const AUTO_DELAY_MS = 12_000

/** Send a message (multipart: id, body, photo?, reply_to?). The client-chosen id makes retries safe. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await chatMember((await params).id)
  if (g.response) return g.response

  const form = await request.formData().catch(() => null)
  if (!form) return Response.json({ error: 'Invalid message' }, { status: 400 })
  const id = String(form.get('id') ?? '')
  const body = String(form.get('body') ?? '').trim()
  const replyTo = String(form.get('reply_to') ?? '') || null
  const photo = form.get('photo')
  const file = photo instanceof File && photo.size > 0 ? photo : null
  if (!UUID.test(id)) return Response.json({ error: 'Message id required' }, { status: 400 })
  if (!body && !file) return Response.json({ error: 'Type a message or add a photo' }, { status: 400 })
  if (body.length > MAX_BODY) return Response.json({ error: 'Message is too long' }, { status: 400 })
  if (file && (!PHOTO_TYPES[file.type] || file.size > MAX_PHOTO_BYTES)) {
    return Response.json({ error: 'Photos must be JPG, PNG, WebP or GIF under 4 MB' }, { status: 400 })
  }

  const existing = async () => {
    const { data } = await g.admin.from('team_chat_messages').select(MESSAGE_FIELDS)
      .eq('id', id).eq('chat_id', g.chat.id).eq('sender_id', g.userId).maybeSingle()
    return data as MessageRow | null
  }
  const already = await existing()
  if (already) return Response.json((await presentMessages(g.admin, [already]))[0])

  let replyingToFixer = false
  if (replyTo) {
    const { data: original } = UUID.test(replyTo)
      ? await g.admin.from('team_chat_messages').select('is_fixer').eq('id', replyTo).eq('chat_id', g.chat.id).maybeSingle()
      : { data: null }
    if (!original) return Response.json({ error: 'The message you replied to isn’t in this chat' }, { status: 400 })
    replyingToFixer = original.is_fixer
  }

  let photoPath: string | null = null
  if (file) {
    photoPath = `${g.chat.id}/${id}.${PHOTO_TYPES[file.type]}`
    const { error } = await g.admin.storage.from(PHOTO_BUCKET)
      .upload(photoPath, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: true })
    if (error) return Response.json({ error: 'Photo upload failed. Try again.' }, { status: 500 })
  }

  const { data, error } = await g.admin.from('team_chat_messages')
    .insert({ id, chat_id: g.chat.id, sender_id: g.userId, body, photo_path: photoPath, reply_to_id: replyTo })
    .select(MESSAGE_FIELDS).single()
  if (error || !data) {
    const raced = error?.code === '23505' ? await existing() : null
    if (raced) return Response.json((await presentMessages(g.admin, [raced]))[0])
    return Response.json({ error: 'Message did not send. Try again.' }, { status: 500 })
  }
  const row = data as MessageRow

  // Replying to one of Fixer's messages is asking Fixer.
  const trigger = replyingToFixer && body && g.chat.fixer_mode !== 'off' ? 'mention' : fixerTrigger(g.chat.fixer_mode, body)
  if (trigger) {
    // Only the newest unprompted question is worth answering.
    if (trigger === 'auto') {
      await g.admin.from('team_chat_fixer_jobs').update({ status: 'passed' })
        .eq('chat_id', g.chat.id).eq('status', 'queued').eq('mentioned', false)
    }
    const { error: jobError } = await g.admin.from('team_chat_fixer_jobs').insert({
      chat_id: g.chat.id,
      message_id: id,
      mentioned: trigger === 'mention',
      not_before: new Date(Date.now() + (trigger === 'auto' ? AUTO_DELAY_MS : 0)).toISOString(),
    })
    if (jobError) console.error('[team-chat] could not queue Fixer', jobError)
  }

  const mentioned = body ? findMentions(body, await chatMembers(g.admin, g.chat.id)).map(p => p.id) : []
  after(() => pushChatMessage(g.admin, g.chat, { senderId: g.userId, senderName: g.userName, body, mentioned }))

  return Response.json((await presentMessages(g.admin, [row]))[0], { status: 201 })
}
