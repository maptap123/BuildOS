import { after } from 'next/server'
import { chatMember } from '@/lib/teamChat/server'
import { isEmoji } from '@/lib/teamChat/emoji'
import { sendPush } from '@/lib/push'
import { UUID } from '@/lib/teamChat/types'

/** Set my reaction on a message (`emoji`), or take it back (`emoji: null`). */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string; messageId: string }> }) {
  const { id, messageId } = await params
  const g = await chatMember(id)
  if (g.response) return g.response
  const body = await request.json().catch(() => null)
  const emoji = body?.emoji
  if (emoji !== null && !isEmoji(emoji)) return Response.json({ error: 'Pick a single emoji' }, { status: 400 })
  if (!UUID.test(messageId)) return Response.json({ error: 'Message not found' }, { status: 404 })

  const { data: message } = await g.admin.from('team_chat_messages')
    .select('seq,sender_id,body').eq('id', messageId).eq('chat_id', g.chat.id).maybeSingle()
  if (!message) return Response.json({ error: 'Message not found' }, { status: 404 })

  if (emoji === null) {
    const { error } = await g.admin.from('team_chat_reactions').delete().eq('message_id', messageId).eq('user_id', g.userId)
    if (error) return Response.json({ error: 'Could not remove your reaction' }, { status: 500 })
    return Response.json({ emoji: null })
  }

  const { data: before } = await g.admin.from('team_chat_reactions')
    .select('emoji').eq('message_id', messageId).eq('user_id', g.userId).maybeSingle()
  const { error } = await g.admin.from('team_chat_reactions').upsert(
    { message_id: messageId, user_id: g.userId, chat_id: g.chat.id, message_seq: message.seq, emoji },
    { onConflict: 'message_id,user_id' },
  )
  if (error) return Response.json({ error: 'Could not save your reaction' }, { status: 500 })

  // Only the author hears about it, and only the first time or when it changes.
  const author = message.sender_id as string | null
  if (author && author !== g.userId && before?.emoji !== emoji) {
    after(async () => {
      const { data: member } = await g.admin.from('team_chat_members')
        .select('muted,users!inner(is_active)').eq('chat_id', g.chat.id).eq('user_id', author).eq('users.is_active', true).maybeSingle()
      if (!member || member.muted) return
      await sendPush(g.admin, [author], {
        title: `${g.userName} · ${g.chat.name}`,
        body: `${emoji} to “${(message.body || 'your photo').slice(0, 120)}”`,
        url: `/chat/${g.chat.id}`,
        tag: `react-${messageId}`,
      })
    })
  }
  return Response.json({ emoji })
}
