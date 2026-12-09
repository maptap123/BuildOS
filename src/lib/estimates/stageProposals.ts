import { randomUUID } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildAiEstimateLines } from './aiLines'
import { priceEstimate } from '@/lib/estimates/totals'

/**
 * Fixer only ever proposes estimate lines
 * =======================================
 * Every add_estimate_lines call that does not come from the Estimate Builder's background
 * worker (which stages through the `stage_fixer_lines` RPC) lands here: the gateway's
 * shared service key, used by SMS and the floating Fixer panel. Shared by both tool
 * dispatchers (`api/agent/route.ts` and `lib/hermes/tools.ts`).
 *
 * There is deliberately no direct-write branch. It used to depend on a "review window"
 * (`estimate_proposal_sessions`) that the builder opened before each turn; when the builder
 * moved to the background worker nothing opened that window any more, so this path quietly
 * became a direct write onto the estimate. Staging unconditionally fails closed: the lines
 * wait in `estimate_line_proposals`, and the Estimate Builder's Fixer tab lists every pending
 * proposal for the estimate, whoever asked for it and however.
 */

type StageResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; error: string }

export async function stageEstimateLineProposals(
  admin: SupabaseClient,
  estimate: { id: string; title: string | null },
  incoming: Record<string, unknown>[],
): Promise<StageResult> {
  const startOrder = await nextProposalSortOrder(admin, estimate.id)
  const drafts = await buildAiEstimateLines(admin, incoming, startOrder)
  if (drafts.length === 0) return { ok: false, status: 400, error: 'No lines to add' }

  const sourced = drafts.filter(d => d.name_status === 'sourced')
  const unsourced = drafts.filter(d => d.name_status === 'unsourced')
  const estimatedCost = Math.round(priceEstimate(sourced).cost * 100) / 100
  const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

  const batchId = randomUUID()
  const { data: staged, error } = await admin
    .from('estimate_line_proposals')
    .insert(drafts.map(d => ({
      estimate_id: estimate.id,
      batch_id:    batchId,
      description: d.description,
      name_status: d.name_status,
      suggested_description: d.suggested_description,
      phase:       d.phase,
      cost_code:   d.cost_code,
      uom:         d.uom,
      quantity:    d.quantity,
      unit_cost:   d.unit_cost,
      labor_cost:  d.labor_cost,
      material_cost: d.material_cost,
      sub_cost:    d.sub_cost,
      markup_pct:  d.markup_pct,
      sort_order:  d.sort_order,
      source:      d.source,
      source_line_id: d.source_line_id,
      cost_item_id: d.cost_item_id,
      comp_job_id: d.comp_job_id,
      comp_estimate_id: d.comp_estimate_id,
      comp_label:  d.comp_label,
      ai_rationale: d.ai_rationale,
    })))
    .select('id')
  if (error) throw error

  const n = staged?.length ?? drafts.length
  const title = estimate.title ?? 'the estimate'
  // Say plainly that nothing was written, or Fixer reports the job as done.
  let message = `Staged ${n} line${n === 1 ? '' : 's'} for review. Nothing has been added to "${title}" yet — an estimator approves them line by line in the Estimate Builder's Fixer tab.`
  if (unsourced.length > 0) {
    message += ` ${unsourced.length} of them matched no past line or cost code, so ${unsourced.length === 1 ? 'it is' : 'they are'} held blank for the estimator to name and price: ${unsourced.map(d => d.suggested_description ?? '(no suggestion)').join('; ')}. Tell them which ${unsourced.length === 1 ? 'one needs' : 'ones need'} attention.`
  }
  if (sourced.length > 0) message += ` The ${sourced.length} sourced line${sourced.length === 1 ? '' : 's'} come to ${money(estimatedCost)}.`

  return {
    ok: true,
    data: {
      proposed: n,
      added: 0,
      sourced: sourced.length,
      needs_naming: unsourced.length,
      estimate: estimate.title,
      estimated_cost: estimatedCost,
      message,
    },
  }
}

/**
 * Where the next batch starts. Pending proposals count too — two turns in a row would
 * otherwise stage overlapping sort orders and interleave once both were approved.
 */
async function nextProposalSortOrder(admin: SupabaseClient, estimateId: string): Promise<number> {
  const [{ data: lastLine }, { data: lastProposal }] = await Promise.all([
    admin.from('estimate_lines').select('sort_order').eq('estimate_id', estimateId)
      .order('sort_order', { ascending: false }).limit(1).maybeSingle(),
    admin.from('estimate_line_proposals').select('sort_order').eq('estimate_id', estimateId)
      .eq('status', 'pending').order('sort_order', { ascending: false }).limit(1).maybeSingle(),
  ])
  const order = (row: unknown) => Number((row as { sort_order?: number } | null)?.sort_order ?? 0)
  return Math.max(order(lastLine), order(lastProposal)) + 1
}
