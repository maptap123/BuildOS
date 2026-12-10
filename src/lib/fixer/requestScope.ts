import { getTool } from './tools'
import type { ToolScope } from './tools/types'

/**
 * What a leased background request (fixer_requests) may do through /api/agent.
 * - 'estimate' (the Estimate Builder's Fixer panel): research pricing, propose and edit lines,
 *   only on the request's own Estimate.
 * - 'proposal_draft' (Draft with Fixer, issue #21): save the draft Proposal, nothing else. It
 *   can never touch Estimate lines; the database refuses that too.
 */
export type RequestKind = 'estimate' | 'proposal_draft'

const SCOPE: Record<RequestKind, ToolScope> = { estimate: 'background', proposal_draft: 'proposal_draft' }

/** Background tools that act on one estimate: only the estimate the request was made on. */
const ESTIMATE_BOUND_TOOLS = ['add_estimate_lines', 'read_estimate_lines', 'change_estimate_line']

export function requestKind(request: { kind?: string | null }): RequestKind {
  return request.kind === 'proposal_draft' ? 'proposal_draft' : 'estimate'
}

/** Why this request may not call this tool, or null when it may. */
export function backgroundRefusal(
  request: { kind?: string | null; estimate_id: string },
  tool: unknown,
  params: Record<string, unknown>,
): string | null {
  const kind = requestKind(request)
  const def = getTool(tool)
  if (!def?.scopes.includes(SCOPE[kind])) {
    return kind === 'proposal_draft'
      ? 'A Proposal draft can only save its own draft Proposal. It never changes the Estimate.'
      : 'This request can only research pricing and propose lines for its own estimate'
  }
  if (ESTIMATE_BOUND_TOOLS.includes(def.name) && params.estimate_id !== request.estimate_id) {
    return 'This request can only research pricing and propose lines for its own estimate'
  }
  return null
}
