/**
 * Letting Fixer (outside the chat) read team chats
 * ================================================
 * The Hermes gateway calls /api/agent with one shared service key, so the server
 * cannot tell who a Fixer conversation is for. When a signed-in person asks
 * Fixer something in BuildOS, we attach a short-lived signed pass naming them.
 * The chat tools require it and only open chats that person belongs to — so no
 * one can ask Fixer to read a chat they are not in.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { senderNames, type Admin } from './server'
import { UUID } from './types'

const TTL_MS = 20 * 60_000

const sign = (payload: string) =>
  createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update('team-chat-access:' + payload).digest('base64url')

export function createChatAccess(userId: string, now = Date.now()): string {
  const payload = `${userId}.${now + TTL_MS}`
  return `${payload}.${sign(payload)}`
}

export function verifyChatAccess(token: unknown, now = Date.now()): string | null {
  if (typeof token !== 'string') return null
  const [userId, expires, signature, extra] = token.split('.')
  if (extra !== undefined || !UUID.test(userId ?? '') || !signature || !(Number(expires) > now)) return null
  const expected = Buffer.from(sign(`${userId}.${expires}`))
  const supplied = Buffer.from(signature)
  return expected.length === supplied.length && timingSafeEqual(expected, supplied) ? userId : null
}

/** Chats this person is in that also have Fixer switched on. */
export async function readableChats(admin: Admin, userId: string) {
  const [{ data, error }, { data: user }] = await Promise.all([
    admin.from('team_chat_members').select('team_chats!inner(id,name,fixer_mode)').eq('user_id', userId),
    admin.from('users').select('is_active').eq('id', userId).single(),
  ])
  if (error) throw error
  if (!user?.is_active) return []
  return (data ?? [])
    .map(r => r.team_chats as unknown as { id: string; name: string; fixer_mode: string })
    .filter(c => c.fixer_mode !== 'off')
    .map(({ id, name }) => ({ chat_id: id, name }))
}

export async function readChat(admin: Admin, chatId: string, options: { query?: unknown; limit?: unknown; before?: unknown }) {
  const limit = Math.min(Math.max(Math.trunc(Number(options.limit ?? 60)) || 60, 1), 200)
  let query = admin.from('team_chat_messages').select('seq,sender_id,is_fixer,body,photo_path,created_at')
    .eq('chat_id', chatId).order('seq', { ascending: false }).limit(limit)
  const search = String(options.query ?? '').replace(/[%_\\]/g, ' ').trim()
  if (search) query = query.ilike('body', `%${search}%`)
  const before = Number(options.before)
  if (before > 0) query = query.lt('seq', before)
  const { data, error } = await query
  if (error) throw error
  const names = await senderNames(admin, data ?? [])
  const messages = (data ?? []).reverse().map(r => ({
    seq: r.seq,
    from: r.is_fixer ? 'Fixer' : names.get(r.sender_id!) ?? 'Former user',
    at: r.created_at,
    text: r.body,
    has_photo: !!r.photo_path,
  }))
  return { messages, older_available: (data?.length ?? 0) === limit }
}
