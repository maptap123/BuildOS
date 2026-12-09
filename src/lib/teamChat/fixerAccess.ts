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
import { listDone, listReactions, repliedTo, senderNames, type Admin } from './server'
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

/** The instant a calendar day (YYYY-MM-DD) begins in Eastern time. */
function easternMidnight(day: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  for (const offset of ['-04:00', '-05:00']) {
    const at = new Date(`${day}T00:00:00${offset}`)
    if (Number.isNaN(at.getTime())) return null
    const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(at)
    if (Number(hour) === 0) return at
  }
  return null
}

const spoken = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
})

export interface ReadOptions {
  /** Every word must appear in the message. */
  query?: unknown
  limit?: unknown
  /** Only messages older than this seq. */
  before?: unknown
  /** The messages surrounding this seq, to see a search result in context. */
  around?: unknown
  /** Eastern calendar days, YYYY-MM-DD, both inclusive. */
  since?: unknown
  until?: unknown
}

export async function readChat(admin: Admin, chatId: string, options: ReadOptions) {
  const limit = Math.min(Math.max(Math.trunc(Number(options.limit ?? 60)) || 60, 1), 200)
  const base = () => admin.from('team_chat_messages')
    .select('id,seq,sender_id,is_fixer,body,photo_path,created_at,reply_to_id,reply_snapshot')
    .eq('chat_id', chatId)
  const around = Math.trunc(Number(options.around))
  let found
  let more = false
  if (around > 0) {
    const half = Math.ceil(limit / 2)
    const [earlier, later] = await Promise.all([
      base().lte('seq', around).order('seq', { ascending: false }).limit(half),
      base().gt('seq', around).order('seq').limit(half),
    ])
    if (earlier.error || later.error) throw earlier.error ?? later.error
    more = earlier.data.length === half
    found = [...earlier.data.reverse(), ...later.data]
  } else {
    let query = base().order('seq', { ascending: false }).limit(limit)
    const words = String(options.query ?? '').replace(/[%_\\]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 8)
    for (const word of words) query = query.ilike('body', `%${word}%`)
    const before = Number(options.before)
    if (before > 0) query = query.lt('seq', before)
    const since = easternMidnight(String(options.since ?? ''))
    if (since) query = query.gte('created_at', since.toISOString())
    const until = easternMidnight(String(options.until ?? ''))
    // The day after, allowing for a 23 or 25 hour day.
    if (until) {
      const next = new Date(until.getTime() + 36 * 3_600_000).toISOString().slice(0, 10)
      query = query.lt('created_at', easternMidnight(next)!.toISOString())
    }
    const { data, error } = await query
    if (error) throw error
    more = data.length === limit
    found = data.reverse()
  }
  const rows = found
  const originals = await repliedTo(admin, rows)
  const names = await senderNames(admin, [...rows, ...originals.values()])
  // A search returns scattered messages, so only the span they cover is read.
  const span = rows.length ? [Number(rows[0].seq), Number(rows[rows.length - 1].seq) + 1] as const : null
  const [reactions, done] = span
    ? await Promise.all([listReactions(admin, chatId, ...span), listDone(admin, chatId, ...span)])
    : [[], []]
  const messages = rows.map(r => {
    const original = r.reply_to_id ? originals.get(r.reply_to_id) : undefined
    const replyingTo = original
      ? { name: original.is_fixer ? 'Fixer' : names.get(original.sender_id!) ?? 'Former user', text: original.body.slice(0, 200) }
      : r.reply_snapshot
    const reacted = reactions.filter(x => x.message_id === r.id).map(x => `${x.emoji} ${x.name}`)
    const mark = done.find(d => d.message_id === r.id)
    return {
      seq: r.seq,
      from: r.is_fixer ? 'Fixer' : names.get(r.sender_id!) ?? 'Former user',
      at: spoken.format(new Date(r.created_at)) + ' ET',
      text: r.body,
      has_photo: !!r.photo_path,
      ...(replyingTo ? { replying_to: replyingTo } : {}),
      ...(reacted.length ? { reactions: reacted } : {}),
      ...(mark ? { marked_done_by: mark.name } : {}),
    }
  })
  return { messages, older_available: more }
}
