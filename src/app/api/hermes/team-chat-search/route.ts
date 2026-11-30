import { timingSafeEqual } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { readableChats, readChat } from '@/lib/teamChat/hermesAccess'

export const maxDuration = 30

function authorized(request: Request) {
  const key = process.env.FIXER_OWNER_CHAT_KEY?.trim()
  const supplied = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
  return !!key && key.length >= 32 && Buffer.byteLength(key) === Buffer.byteLength(supplied)
    && timingSafeEqual(Buffer.from(key), Buffer.from(supplied))
}

/**
 * Team chat search for the owner talking to Fixer in Discord or the Hermes app.
 * Only the Hermes `team-chats` plugin holds this key, and it calls only after
 * checking the live session is the owner's. Whose chats are readable is fixed
 * here, never taken from the request.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const owner = process.env.FIXER_OWNER_USER_ID?.trim()
  if (!owner) return Response.json({ error: 'Chat search is not set up' }, { status: 503 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid request' }, { status: 400 })

  const admin = createAdminClient()
  try {
    const chats = await readableChats(admin, owner)
    const wanted = body.chat_id ? chats.filter(c => c.chat_id === body.chat_id) : chats
    if (body.chat_id && !wanted.length) return Response.json({ error: 'That chat is not available' }, { status: 403 })
    if (body.around && !body.chat_id) return Response.json({ error: '`around` needs a chat_id' }, { status: 400 })
    const limit = Math.min(Number(body.limit) || 40, 100)
    const results = await Promise.all(wanted.slice(0, 10).map(async chat => ({
      ...chat,
      ...await readChat(admin, chat.chat_id, { ...body, limit }),
    })))
    return Response.json({ chats: results }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[team-chat search]', err)
    return Response.json({ error: 'Could not search the chats' }, { status: 503 })
  }
}
