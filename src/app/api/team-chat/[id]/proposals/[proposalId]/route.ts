import { chatMember } from '@/lib/teamChat/server'
import { ACTIONS, applyProposal, type ProposalRow } from '@/lib/teamChat/proposals'
import { loadAccess } from '@/lib/access/server'
import type { Action } from '@/lib/access/access'
import type { PermissionModule } from '@/types'
import { UUID } from '@/lib/teamChat/types'

export const maxDuration = 30

/** A claim this old belongs to a request that died; someone may try again. */
const RETRY_AFTER_MS = 60_000

/** Approve or decline a change Fixer drafted. Only a signed-in chat member can. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string; proposalId: string }> }) {
  const { id, proposalId } = await params
  const g = await chatMember(id)
  if (g.response) return g.response
  const body = await request.json().catch(() => null)
  const decision = body?.decision
  if (decision !== 'approve' && decision !== 'decline') return Response.json({ error: 'decision must be approve or decline' }, { status: 400 })
  if (!UUID.test(proposalId)) return Response.json({ error: 'Change not found' }, { status: 404 })

  const { data } = await g.admin.from('team_chat_proposals')
    .select('id,chat_id,action,record_id,payload,expected_updated_at,requested_by,status,expires_at')
    .eq('id', proposalId).eq('chat_id', g.chat.id).not('message_id', 'is', null).maybeSingle()
  const proposal = data as ProposalRow | null
  if (!proposal) return Response.json({ error: 'Change not found' }, { status: 404 })

  const need = ACTIONS[proposal.action]
  const access = await loadAccess(g.admin, g.userId)
  const allowed = access.can(need.module as PermissionModule, need.flag.slice('can_'.length) as Action)
  // Whoever asked for a change may also withdraw it.
  if (!allowed && !(decision === 'decline' && proposal.requested_by === g.userId)) {
    return Response.json({ error: `You don’t have permission to approve ${need.module} changes` }, { status: 403 })
  }
  if (Date.parse(proposal.expires_at) <= Date.now()) {
    return Response.json({ error: 'This card expired. Ask Fixer again.' }, { status: 409 })
  }

  const now = new Date()
  const claim = g.admin.from('team_chat_proposals')
    .update({ status: decision === 'approve' ? 'applying' : 'declined', decided_by: g.userId, decided_at: now.toISOString() })
    .eq('id', proposal.id)
  const { data: claimed, error } = await (decision === 'approve'
    ? claim.or(`status.eq.pending,and(status.eq.applying,decided_at.lt.${new Date(now.getTime() - RETRY_AFTER_MS).toISOString()})`)
    : claim.eq('status', 'pending')
  ).select('id')
  if (error) return Response.json({ error: 'Could not record your decision' }, { status: 503 })
  if (!claimed?.length) return Response.json({ error: 'Someone already decided this one' }, { status: 409 })
  if (decision === 'decline') return Response.json({ status: 'declined' })

  let failure: string | null = null
  try {
    await applyProposal(g.admin, proposal, g.userId)
  } catch (err) {
    failure = (err as Error).message
  }
  const status = failure ? 'failed' : 'applied'
  await g.admin.from('team_chat_proposals').update({ status, error: failure }).eq('id', proposal.id)
  return failure ? Response.json({ status, error: failure }, { status: 409 }) : Response.json({ status })
}
