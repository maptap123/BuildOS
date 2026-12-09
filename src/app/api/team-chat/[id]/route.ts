import { chatMember, chatMembers, listDone, listReactions, presentMessages, MESSAGE_FIELDS, type MessageRow } from '@/lib/teamChat/server'
import { listProposals } from '@/lib/teamChat/proposals'
import { UUID } from '@/lib/teamChat/types'
import type { TablesUpdate } from '@/types/database'

const PAGE = 60

/**
 * Messages in one chat. `?after=<seq>` polls for new ones, `?before=<seq>` pages
 * back, and neither returns the latest page. Reading marks the chat read.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await chatMember((await params).id)
  if (g.response) return g.response

  const search = new URL(request.url).searchParams
  const after = Number(search.get('after') ?? 0) || 0
  const before = Number(search.get('before') ?? 0) || 0

  let query = g.admin.from('team_chat_messages').select(MESSAGE_FIELDS).eq('chat_id', g.chat.id)
  if (after) query = query.gt('seq', after).order('seq').limit(200)
  else {
    if (before) query = query.lt('seq', before)
    query = query.order('seq', { ascending: false }).limit(PAGE + 1)
  }
  const [{ data, error }, members, { data: jobs }, { data: health }, proposals] = await Promise.all([
    query,
    chatMembers(g.admin, g.chat.id),
    g.admin.from('team_chat_fixer_jobs').select('mentioned,status')
      .eq('chat_id', g.chat.id).in('status', ['queued', 'running']),
    g.admin.from('fixer_worker_health').select('seen_at').eq('id', 'team-chat').maybeSingle(),
    listProposals(g.admin, g.chat.id, g.userId),
  ])
  if (error) return Response.json({ error: 'Could not load messages' }, { status: 503 })

  let rows = (data ?? []) as MessageRow[]
  const hasMore = !after && rows.length > PAGE
  if (!after) rows = rows.slice(0, PAGE).reverse()

  const newest = rows.length ? Number(rows[rows.length - 1].seq) : 0

  // Reactions and done marks change on old messages too, so a poll re-reads them for everything
  // the viewer has loaded (`from`). Other requests cover just the page returned.
  const oldest = rows.length ? Number(rows[0].seq) : 0
  const from = Number(search.get('from') ?? 0) || (after ? after + 1 : oldest)
  const [reactions, done] = await Promise.all([
    listReactions(g.admin, g.chat.id, from, before),
    listDone(g.admin, g.chat.id, from, before),
  ])
  if (!before && newest > g.lastReadSeq) {
    await g.admin.from('team_chat_members').update({ last_read_seq: newest })
      .eq('chat_id', g.chat.id).eq('user_id', g.userId).lt('last_read_seq', newest)
  }

  return Response.json({
    chat: { ...g.chat, muted: g.muted },
    members,
    messages: await presentMessages(g.admin, rows),
    proposals,
    reactions,
    done,
    has_more: hasMore,
    fixer: {
      // Unprompted checks stay invisible — Fixer may decide to say nothing.
      thinking: !!jobs?.some(j => j.mentioned),
      online: !!health && Date.now() - Date.parse(health.seen_at) < 120_000,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

/** Chat settings. Any member can change them; `muted` applies only to the caller. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await chatMember((await params).id)
  if (g.response) return g.response
  const body = await request.json().catch(() => null)
  if (!body) return Response.json({ error: 'Invalid request' }, { status: 400 })

  const updates: Record<string, string | number | boolean> = {}
  if (typeof body.follow_replies === 'boolean' && body.follow_replies !== g.chat.follow_replies) {
    updates.follow_replies = body.follow_replies
    if (body.follow_replies) {
      // Start from now rather than working back through old messages.
      const { data: latest } = await g.admin.from('team_chat_messages').select('seq')
        .eq('chat_id', g.chat.id).order('seq', { ascending: false }).limit(1).maybeSingle()
      updates.followups_scanned_seq = Number(latest?.seq ?? 0)
    }
  }
  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 80) return Response.json({ error: 'Name must be 1–80 characters' }, { status: 400 })
    updates.name = name
  }
  if (body.fixer_mode !== undefined) {
    if (!['off', 'mention', 'auto'].includes(body.fixer_mode)) return Response.json({ error: 'Invalid Fixer setting' }, { status: 400 })
    updates.fixer_mode = body.fixer_mode
  }
  if (Object.keys(updates).length) {
    const { error } = await g.admin.from('team_chats').update(updates as TablesUpdate<'team_chats'>).eq('id', g.chat.id)
    if (error) return Response.json({ error: 'Could not save settings' }, { status: 500 })
    if (updates.fixer_mode === 'off') {
      await g.admin.from('team_chat_fixer_jobs').update({ status: 'passed', lease: null, lease_until: null })
        .eq('chat_id', g.chat.id).in('status', ['queued', 'running'])
    }
  }

  if (typeof body.muted === 'boolean') {
    await g.admin.from('team_chat_members').update({ muted: body.muted }).eq('chat_id', g.chat.id).eq('user_id', g.userId)
  }

  if (Array.isArray(body.add_member_ids) && body.add_member_ids.length) {
    const ids = body.add_member_ids.filter((id: unknown): id is string => typeof id === 'string' && UUID.test(id))
    const { data: active } = await g.admin.from('users').select('id').in('id', ids).eq('is_active', true)
    if (active?.length) {
      const { error } = await g.admin.from('team_chat_members')
        .upsert(active.map(u => ({ chat_id: g.chat.id, user_id: u.id })), { onConflict: 'chat_id,user_id', ignoreDuplicates: true })
      if (error) return Response.json({ error: 'Could not add people' }, { status: 500 })
    }
  }

  if (typeof body.remove_member_id === 'string' && UUID.test(body.remove_member_id)) {
    const { error } = await g.admin.from('team_chat_members').delete()
      .eq('chat_id', g.chat.id).eq('user_id', body.remove_member_id)
    if (error) return Response.json({ error: 'Could not remove that person' }, { status: 500 })
  }

  return Response.json({ saved: true })
}
