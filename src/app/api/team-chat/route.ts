import { chatUser } from '@/lib/teamChat/server'
import { UUID } from '@/lib/teamChat/types'

/** My chats (with unread counts) and the people I can start one with. */
export async function GET(request: Request) {
  const g = await chatUser()
  if (g.response) return g.response
  const { data: chats, error } = await g.admin.rpc('team_chat_overview', { p_user: g.userId })
  if (error) return Response.json({ error: 'Could not load chats' }, { status: 503 })

  // The nav badge only needs the count.
  if (new URL(request.url).searchParams.get('count') === '1') {
    const unread = (chats as { unread: number; muted: boolean }[])
      .reduce((sum, c) => sum + (c.muted ? 0 : Number(c.unread)), 0)
    return Response.json({ unread }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const { data: people } = await g.admin.from('users').select('id,full_name').eq('is_active', true).order('full_name')
  return Response.json(
    { me: g.userId, chats, people: (people ?? []).filter(p => p.full_name) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/** Start a group chat. The creator is always a member. */
export async function POST(request: Request) {
  const g = await chatUser()
  if (g.response) return g.response
  const body = await request.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const requested: unknown[] = Array.isArray(body?.member_ids) ? body.member_ids : []
  const ids = [...new Set([g.userId, ...requested.filter((id): id is string => typeof id === 'string' && UUID.test(id))])]
  if (!name || name.length > 80) return Response.json({ error: 'Give the chat a name (up to 80 characters)' }, { status: 400 })
  if (ids.length < 2) return Response.json({ error: 'Add at least one other person' }, { status: 400 })

  const { data: active } = await g.admin.from('users').select('id').in('id', ids).eq('is_active', true)
  if ((active?.length ?? 0) !== ids.length) return Response.json({ error: 'Everyone in a chat must be an active user' }, { status: 400 })

  const { data: chat, error } = await g.admin.from('team_chats').insert({ name, created_by: g.userId }).select('id').single()
  if (error || !chat) return Response.json({ error: 'Could not create chat' }, { status: 500 })
  const { error: memberError } = await g.admin.from('team_chat_members').insert(ids.map(user_id => ({ chat_id: chat.id, user_id })))
  if (memberError) {
    await g.admin.from('team_chats').delete().eq('id', chat.id)
    return Response.json({ error: 'Could not add members' }, { status: 500 })
  }
  return Response.json({ id: chat.id }, { status: 201 })
}
