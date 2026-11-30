import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendPush } from '@/lib/push'
import { UUID, type ChatMessage, type ChatPerson } from './types'

export type Admin = ReturnType<typeof createAdminClient>

export const PHOTO_BUCKET = 'team-chat'
const PHOTO_URL_SECONDS = 60 * 60 * 24

export const MESSAGE_FIELDS = 'id,seq,sender_id,is_fixer,body,photo_path,created_at'

export interface MessageRow {
  id: string
  seq: number
  sender_id: string | null
  is_fixer: boolean
  body: string
  photo_path: string | null
  created_at: string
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
    .select('muted,last_read_seq,team_chats!inner(id,name,fixer_mode)')
    .eq('chat_id', chatId)
    .eq('user_id', base.userId)
    .maybeSingle()
  if (!member) return notFound
  const chat = member.team_chats as unknown as { id: string; name: string; fixer_mode: 'off' | 'mention' | 'auto' }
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

export async function presentMessages(admin: Admin, rows: MessageRow[]): Promise<ChatMessage[]> {
  const names = await senderNames(admin, rows)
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
  }))
}

/** Phone notification to everyone else in the chat who hasn't muted it. Never throws. */
export async function pushChatMessage(
  admin: Admin,
  chat: { id: string; name: string },
  message: { senderId: string | null; senderName: string; body: string },
) {
  try {
    const { data } = await admin
      .from('team_chat_members')
      .select('user_id,users!inner(is_active)')
      .eq('chat_id', chat.id)
      .eq('muted', false)
      .eq('users.is_active', true)
    const recipients = (data ?? []).map(r => r.user_id as string).filter(id => id !== message.senderId)
    await sendPush(admin, recipients, {
      title: `${message.senderName} · ${chat.name}`,
      body: message.body ? message.body.slice(0, 180) : 'Sent a photo',
      url: `/chat/${chat.id}`,
      tag: `chat-${chat.id}`,
    })
  } catch (err) {
    console.error('[team-chat] push failed', err)
  }
}
