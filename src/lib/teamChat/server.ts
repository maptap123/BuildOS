import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPush } from '@/lib/push'
import { UUID, type ChatDone, type ChatMessage, type ChatPerson, type ChatReaction } from './types'

export type Admin = ReturnType<typeof createAdminClient>

export const PHOTO_BUCKET = 'team-chat'
const PHOTO_URL_SECONDS = 60 * 60 * 24

export const MESSAGE_FIELDS = 'id,seq,sender_id,is_fixer,body,photo_path,created_at,reply_to_id,reply_snapshot'

export interface MessageRow {
  id: string
  seq: number
  sender_id: string | null
  is_fixer: boolean
  body: string
  photo_path: string | null
  created_at: string
  reply_to_id: string | null
  reply_snapshot: { name: string; text: string } | null
}

/** Signed-in, active BuildOS user. */
export async function chatUser() {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return { response: Response.json({ error: 'Unauthorized' }, { status: 401 }) }
  const admin = createAdminClient()
  const { data: profile } = await admin.from('users').select('is_active,full_name').eq('id', user.id).single()
  if (!profile?.is_active) return { response: Response.json({ error: 'Account is not active' }, { status: 403 }) }
  return { admin, userId: user.id, userName: (profile.full_name as string | null) ?? 'Someone' }
}

/** chatUser plus membership of this chat. A non-member gets the same answer as a missing chat. */
export async function chatMember(chatId: string) {
  const base = await chatUser()
  if (base.response) return base
  const notFound = { response: Response.json({ error: 'Chat not found' }, { status: 404 }) }
  if (!UUID.test(chatId)) return notFound
  const { data: member } = await base.admin
    .from('team_chat_members')
    .select('muted,last_read_seq,team_chats!inner(id,name,fixer_mode,follow_replies)')
    .eq('chat_id', chatId)
    .eq('user_id', base.userId)
    .maybeSingle()
  if (!member) return notFound
  const chat = member.team_chats as unknown as { id: string; name: string; fixer_mode: 'off' | 'mention' | 'auto'; follow_replies: boolean }
  return { ...base, chat, muted: member.muted as boolean, lastReadSeq: Number(member.last_read_seq) }
}

export async function chatMembers(admin: Admin, chatId: string): Promise<ChatPerson[]> {
  const { data, error } = await admin
    .from('team_chat_members')
    .select('user_id,users!inner(full_name,is_active)')
    .eq('chat_id', chatId)
  if (error) throw error
  return (data ?? [])
    .map(row => {
      const user = row.users as unknown as { full_name: string | null; is_active: boolean }
      return { id: row.user_id as string, full_name: user.full_name ?? 'Unnamed', is_active: user.is_active }
    })
    .filter(m => m.is_active)
    .map(({ id, full_name }) => ({ id, full_name }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
}

/** Names for senders, including people who have since left the chat. */
export async function senderNames(admin: Admin, rows: { sender_id: string | null }[]) {
  const ids = [...new Set(rows.map(r => r.sender_id).filter((id): id is string => !!id))]
  if (ids.length === 0) return new Map<string, string>()
  const { data } = await admin.from('users').select('id,full_name').in('id', ids)
  return new Map((data ?? []).map(u => [u.id as string, (u.full_name as string | null) ?? 'Unnamed']))
}

/** The originals that these messages reply to. */
export async function repliedTo(admin: Admin, rows: { reply_to_id: string | null }[]) {
  const ids = [...new Set(rows.map(r => r.reply_to_id).filter((id): id is string => !!id))]
  const found: { id: string; seq: number; sender_id: string | null; is_fixer: boolean; body: string }[] = []
  // In batches: a long id list would overflow the request URL.
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await admin.from('team_chat_messages')
      .select('id,seq,sender_id,is_fixer,body').in('id', ids.slice(i, i + 100))
    if (error) throw error
    found.push(...(data ?? []))
  }
  return new Map(found.map(m => [m.id, m]))
}

export async function presentMessages(admin: Admin, rows: MessageRow[]): Promise<ChatMessage[]> {
  const originals = await repliedTo(admin, rows)
  const names = await senderNames(admin, [...rows, ...originals.values()])
  const paths = rows.map(r => r.photo_path).filter((p): p is string => !!p)
  const urls = new Map<string, string>()
  if (paths.length) {
    const { data } = await admin.storage.from(PHOTO_BUCKET).createSignedUrls(paths, PHOTO_URL_SECONDS)
    for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl)
  }
  return rows.map(r => ({
    id: r.id,
    seq: Number(r.seq),
    sender_id: r.sender_id,
    sender_name: r.is_fixer ? 'Fixer' : (r.sender_id && names.get(r.sender_id)) || 'Former user',
    is_fixer: r.is_fixer,
    body: r.body,
    photo_url: r.photo_path ? urls.get(r.photo_path) ?? null : null,
    created_at: r.created_at,
    reply: replyRef(r, originals, names),
  }))
}

function replyRef(
  row: MessageRow,
  originals: Awaited<ReturnType<typeof repliedTo>>,
  names: Map<string, string>,
): ChatMessage['reply'] {
  const original = row.reply_to_id ? originals.get(row.reply_to_id) : undefined
  if (original) {
    return {
      id: original.id,
      seq: Number(original.seq),
      name: original.is_fixer ? 'Fixer' : (original.sender_id && names.get(original.sender_id)) || 'Former user',
      text: original.body ? original.body.slice(0, 200) : 'Photo',
    }
  }
  return row.reply_snapshot ? { id: null, seq: null, ...row.reply_snapshot } : null
}

/** Reactions on messages from `fromSeq` up to (not including) `beforeSeq`. */
export async function listReactions(admin: Admin, chatId: string, fromSeq: number, beforeSeq = 0): Promise<ChatReaction[]> {
  const rows: { message_id: string; user_id: string; emoji: string }[] = []
  // The API caps a response at 1000 rows, and a long history can pass that.
  for (let page = 0; page < 10; page++) {
    let query = admin.from('team_chat_reactions').select('message_id,user_id,emoji')
      .eq('chat_id', chatId).gte('message_seq', fromSeq)
    if (beforeSeq) query = query.lt('message_seq', beforeSeq)
    const { data, error } = await query.order('message_seq', { ascending: false }).order('created_at')
      .order('user_id').range(page * 1000, page * 1000 + 999)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < 1000) break
  }
  const names = await senderNames(admin, rows.map(r => ({ sender_id: r.user_id })))
  return rows.map(r => ({ ...r, name: names.get(r.user_id) ?? 'Former user' }))
}

/** Completed messages from `fromSeq` up to (not including) `beforeSeq`. */
export async function listDone(admin: Admin, chatId: string, fromSeq: number, beforeSeq = 0): Promise<ChatDone[]> {
  const rows: { id: string; completed_by: string | null }[] = []
  for (let page = 0; page < 10; page++) {
    let query = admin.from('team_chat_messages').select('id,completed_by')
      .eq('chat_id', chatId).not('completed_at', 'is', null).gte('seq', fromSeq)
    if (beforeSeq) query = query.lt('seq', beforeSeq)
    const { data, error } = await query.order('seq', { ascending: false }).range(page * 1000, page * 1000 + 999)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < 1000) break
  }
  const names = await senderNames(admin, rows.map(r => ({ sender_id: r.completed_by })))
  return rows.map(r => ({ message_id: r.id, name: (r.completed_by && names.get(r.completed_by)) || 'Former user' }))
}

/** Phone notification to everyone else in the chat who hasn't muted it. Never throws. */
export async function pushChatMessage(
  admin: Admin,
  chat: { id: string; name: string },
  message: { senderId: string | null; senderName: string; body: string; mentioned?: string[] },
) {
  try {
    const { data } = await admin
      .from('team_chat_members')
      .select('user_id,users!inner(is_active)')
      .eq('chat_id', chat.id)
      .eq('muted', false)
      .eq('users.is_active', true)
    const mentioned = (message.mentioned ?? []).filter(id => id !== message.senderId)
    const recipients = (data ?? []).map(r => r.user_id as string)
      .filter(id => id !== message.senderId && !mentioned.includes(id))
    const text = message.body ? message.body.slice(0, 180) : 'Sent a photo'
    await sendPush(admin, recipients, {
      title: `${message.senderName} · ${chat.name}`,
      body: text,
      url: `/chat/${chat.id}`,
      tag: `chat-${chat.id}`,
    })
    // Being named reaches you even when the chat is muted.
    if (mentioned.length) {
      await sendPush(admin, mentioned, {
        title: `${message.senderName} mentioned you · ${chat.name}`,
        body: text,
        url: `/chat/${chat.id}`,
        tag: `chat-${chat.id}`,
      })
    }
  } catch (err) {
    console.error('[team-chat] push failed', err)
  }
}
