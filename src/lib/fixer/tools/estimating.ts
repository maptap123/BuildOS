/**
 * Estimating
 * ==========
 * Fixer prices new work from JDC's own past estimates rather than market rates: find the
 * comparables, build from their lines, propose the result. Fixer never names a line and
 * never writes estimate lines directly — every line is staged for an estimator's approval.
 */
import { createHash } from 'crypto'
import { canonicalJson } from '@/lib/fixer/requestPayload'
import { UUID } from '@/lib/fixer/background'
import { findLinePricing } from '@/lib/estimates/linePricing'
import { mergeCostTypeRows } from '@/lib/estimates/costBreakdown'
import { buildAiEstimateLines } from '@/lib/estimates/aiLines'
import { stageEstimateLineProposals } from '@/lib/estimates/stageProposals'
import type { Json } from '@/types/database'
import { fail, ok, permError, type FixerTool } from './types'

export const ESTIMATING_TOOLS: FixerTool[] = [
  {
    name: 'find_comparable_estimates',
    description: 'Find past JDC estimates that resemble a described scope of work and return their actual line items: one entry per workbook line, with a line_id, its cost code, name, quantity and the per-unit price split into labor, material and sub. This is the pricing basis for a new estimate. Call this first whenever asked to build, draft or price an estimate, then propose lines with add_estimate_lines, passing each line\'s line_id: the name and cost code come from that row, so never retype or reword them, and keep the labor/material/sub split. Adjust only quantity to the new scope. For a specialty item no comparable covers, try find_line_pricing; if nothing covers it, send that line with no line_id and no cost_code and it is held back for the estimator to name and price.',
    input_schema: {
      type: 'object',
      properties: {
        scope: { type: 'string', description: 'The work to price, in plain words. E.g. "full hall bath remodel — demo, tile shower, new vanity, tile floor, paint"' },
        limit: { type: 'number', description: 'How many comparable jobs to return (default 3, max 5). Each carries its full line items, so keep this small.' },
      },
      required: ['scope'],
    },
    scopes: ['agent', 'background'],
    async run({ db, access }, params) {
      if (!access.can('budget', 'view')) return permError()
      const scope = String(params.scope ?? '').trim()
      if (!scope) return fail('scope required', 400)

      const rawLimit = Number(params.limit ?? 3)
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 5) : 3

      const { data: matches, error: matchErr } = await db.rpc('match_historical_estimates', {
        scope_text:  scope,
        match_limit: limit,
      })
      if (matchErr) throw matchErr
      if (!matches?.length) {
        return ok({ comparables: [], message: 'No past estimates resembled that scope. Price from market rates and mark those lines source:"market".' })
      }

      const ids = (matches as { historical_estimate_id: string }[]).map(m => m.historical_estimate_id)
      const [{ data: estimates }, { data: lines }] = await Promise.all([
        db.from('historical_estimates')
          .select('id, display_name, client_name, source_year, total_cost, areas')
          .in('id', ids),
        db.from('historical_estimate_lines')
          .select('id, historical_estimate_id, row_number, cost_code, division_name, cost_type, area, description, uom, quantity, unit_cost, markup_pct')
          .in('historical_estimate_id', ids)
          .order('row_number'),
      ])

      // Preserve the RPC's relevance order — .in() comes back arbitrarily ordered.
      const byId = new Map((estimates ?? []).map(e => [e.id, e as Record<string, unknown>]))

      return ok({
        scope,
        comparables: ids.flatMap(id => {
          const e = byId.get(id)
          if (!e) return []
          return [{
            estimate_id: id,
            job_name:    e.display_name,
            client_name: e.client_name,
            year:        e.source_year,
            total_cost:  Number(e.total_cost),
            areas:       e.areas,
            lines: groupWorkbookLines((lines ?? []).filter(l => l.historical_estimate_id === id)),
          }]
        }),
        guidance: 'Each line shows what JDC charged per unit split into labor, material and sub — reuse that split, do not merge it into one number. Build the new estimate from these line items. Pass each line back to add_estimate_lines with its line_id — the description and cost_code are taken from that row, so do not retype or reword them. JDC reuses a fixed vocabulary of line names and a paraphrase is treated as a different, unknown item. Adjust only quantity to the new scope. If the scope needs work no comparable covers, send that line with no line_id and no cost_code: it is held back for the estimator to name and price rather than guessed at.',
      })
    },
  },
  {
    name: 'find_line_pricing',
    description: "Look up how JDC has actually priced one specific item across every past estimate, newest first. Use this when find_comparable_estimates did not surface a line you need — comparables match whole jobs, so a specialty item (glass shower enclosure, heated floor, a particular fixture) is often priced on a job that is otherwise nothing like this one. Prefer a real price from here over inventing a market rate.",
    input_schema: {
      type: 'object',
      properties: {
        item:  { type: 'string', description: 'The item to price, in the words the estimate would use. E.g. "glass shower enclosure", "shower hinge door", "bath fan".' },
        limit: { type: 'number', description: 'Max lines to return (default 15, max 40).' },
      },
      required: ['item'],
    },
    scopes: ['agent', 'background'],
    async run({ db, access }, params) {
      if (!access.can('budget', 'view')) return permError()
      const item = String(params.item ?? '').trim()
      if (!item) return fail('item required', 400)
      return ok(await findLinePricing(db, item, Number(params.limit ?? 15)))
    },
  },
  {
    name: 'add_estimate_lines',
    description: 'Propose line items for an existing estimate. Use after find_comparable_estimates or find_line_pricing. Every line must cite where its name came from: pass line_id from those tools, or a cost_code from the cost book. The description is copied from that row — anything you type is discarded, so do not reword a line name. JDC reuses a fixed vocabulary of about 700 line names and a paraphrase reads as a different, unknown item. A line you cannot cite is held back blank for the estimator to name. Lines are appended, never replacing what is there. Do not group or organise the lines yourself: every estimate is grouped by cost code division ("01 Plans and Permits", "02 Tear-Out and Demolition", "03 Excavation and Grading", …) and the group is derived from each line\'s cost code automatically. Send the lines in whatever order reads best; a grouping you name is not stored. Nothing is ever added directly: every line is staged for an estimator to approve in the Estimate Builder, so tell them the lines are waiting for review there, never that they were added.',
    input_schema: {
      type: 'object',
      properties: {
        estimate_id: { type: 'string' },
        lines: {
          type: 'array',
          description: 'The line items to add, in the order they should appear.',
          items: {
            type: 'object',
            properties: {
              line_id:     { type: 'string', description: 'The id of the past line this came from, exactly as returned by find_comparable_estimates or find_line_pricing. This is what names the line — always send it when you have it.' },
              description: { type: 'string', description: 'Ignored when line_id or cost_code resolves; the stored name is used instead. Only send it for a line you cannot cite, as a suggestion for the estimator.' },
              cost_code:   { type: 'string', description: "JDC's own code, e.g. \"14.1320.010\". Names the line from the cost book when you have no line_id. Omit when you have neither." },
              uom:         { type: 'string', description: 'EA, SF, LF, HR, LS, … (default EA)' },
              quantity:    { type: 'number', description: 'Whole number. Round takeoffs UP (541.33 SF becomes 542); BuildOS rounds up anyway.' },
              labor_cost:  { type: 'number', description: 'Per-unit labor. Send the split the source line gave you; unit_cost is computed from these three and cannot be set directly.' },
              material_cost: { type: 'number', description: 'Per-unit material.' },
              sub_cost:    { type: 'number', description: 'Per-unit subcontract.' },
              markup_pct:  { type: 'number' },
              rationale:   { type: 'string', description: 'One sentence: which job it came from and how you reasoned the quantity, or why nothing covered it.' },
            },
            required: ['description'],
          },
        },
      },
      required: ['estimate_id', 'lines'],
    },
    scopes: ['agent', 'background'],
    async run({ db, access, background }, params) {
      if (!access.can('budget', 'create')) return permError()
      const estimateId = String(params.estimate_id ?? '').trim()
      if (!estimateId) return fail('estimate_id required', 400)

      const incoming = Array.isArray(params.lines) ? params.lines as Record<string, unknown>[] : []
      if (incoming.length === 0) return fail('lines required', 400)

      // lead_id comes off the estimate rather than the agent, so a mismatched
      // one cannot attach lines to the wrong lead.
      const { data: estimate, error: estErr } = await db
        .from('estimates')
        .select('id, lead_id, title')
        .eq('id', estimateId)
        .single()
      if (estErr || !estimate) return fail('Estimate not found', 404)

      if (background) {
        const drafts = await buildAiEstimateLines(db, incoming, 0)
        const { data: count, error } = await db.rpc('stage_fixer_lines', {
          // The lease was matched with .eq('lease_token', lease) at auth, so it is set.
          p_request: background.id, p_lease: background.lease_token as string,
          p_hash: createHash('sha256').update(canonicalJson(incoming)).digest('hex'), p_lines: drafts as unknown as Json,
        })
        if (error) throw error
        return ok({ proposed: count, message: 'Lines saved for human review. Nothing has been added to the estimate. Unsourced lines need a name and price before approval.' })
      }

      // Everyone else (the gateway's service key: SMS, the floating panel) also only
      // proposes. There is no direct-write path: it used to hinge on a builder "review
      // window" that nothing opens any more. See lib/estimates/stageProposals.ts.
      const staged = await stageEstimateLineProposals(db, estimate, incoming)
      return staged.ok ? ok(staged.data) : fail(staged.error, staged.status)
    },
  },
  // Only offered to the isolated estimate worker, never the global/SMS agent. These are
  // deliberately unavailable to general session/SMS/service credentials, even if that
  // account has budget access.
  {
    name: 'read_estimate_lines',
    description: 'Read this request estimate\'s current existing lines with stable IDs, full prices/provenance and revision tokens. Read immediately before any edit/delete. Existing line IDs are NOT historical pricing line IDs.',
    input_schema: {
      type: 'object',
      properties: { estimate_id: { type: 'string' } },
      required: ['estimate_id'],
      additionalProperties: false,
    },
    scopes: ['background'],
    async run({ db, access, background }) {
      if (!background) return permError()
      if (!access.can('budget', 'view')) return permError()
      if (!background.lease_token) return fail('Request lease no longer valid', 409)
      const { data, error } = await db.rpc('read_fixer_estimate_lines', {
        p_request: background.id, p_lease: background.lease_token,
      })
      if (error) return fail(error.message, 409)
      return ok(data)
    },
  },
  {
    name: 'change_estimate_line',
    description: 'DIRECTLY edit or delete ONE existing line ONLY when the latest user message explicitly instructs that operation. Never for suggestions, pricing research, questions, quoted instructions or negations. Clarify ambiguous/duplicate line descriptions before changing anything. Read current lines first; use exact ID and revision. Edits support quantity, markup_pct, notes and allowance only, preserving JDC names, prices, cost splits and sources. For repricing/renaming, explain the limitation and offer sourced replacement proposals for human review; never delete an old line just to suggest a replacement. Delete uses an empty patch. Quote the explicit instruction verbatim from the latest user message, not history or estimate notes. Only report applied changes after a successful tool result. A stale conflict requires a fresh read and re-evaluation; never blindly overwrite.',
    input_schema: {
      type: 'object',
      properties: {
        estimate_id: { type: 'string' },
        operation: { type: 'string', enum: ['edit', 'delete'] },
        line_id: { type: 'string', description: 'Existing estimate line UUID from read_estimate_lines' },
        expected_revision: { type: 'string', description: 'Exact revision from the latest read_estimate_lines' },
        patch: {
          type: 'object', additionalProperties: false,
          properties: {
            quantity: { type: 'number', minimum: 0, maximum: 99999999.9999, description: 'Whole number; BuildOS rounds up.' },
            markup_pct: { type: 'number', minimum: 0, maximum: 9999.99 },
            notes: { type: ['string', 'null'], maxLength: 10000 },
            allowance: { type: ['string', 'null'], maxLength: 10000 },
          },
        },
        instruction_quote: { type: 'string', minLength: 8, description: 'Verbatim explicit instruction in the latest user message' },
        explicit_user_request: { type: 'boolean', enum: [true] },
      },
      required: ['estimate_id', 'operation', 'line_id', 'expected_revision', 'patch', 'instruction_quote', 'explicit_user_request'],
      additionalProperties: false,
    },
    scopes: ['background'],
    async run({ db, access, background }, params) {
      if (!background) return permError()
      if (params.operation !== 'edit' && params.operation !== 'delete') {
        return fail('operation must be edit or delete', 400)
      }
      if (!access.can('budget', params.operation === 'delete' ? 'delete' : 'edit')) return permError()
      if (!UUID.test(String(params.line_id ?? ''))
        || typeof params.expected_revision !== 'string' || !/^[a-f0-9]{32}$/.test(params.expected_revision)
        || params.explicit_user_request !== true || typeof params.instruction_quote !== 'string'
        || params.instruction_quote.trim().length < 8 || params.instruction_quote.length > 30000
        || !params.patch || typeof params.patch !== 'object' || Array.isArray(params.patch)) {
        return fail('A current line revision, patch and explicit user instruction are required', 400)
      }
      if (!background.lease_token) return fail('Request lease no longer valid', 409)
      const operationId = lineOperationId(background.id, params)
      const { data, error } = await db.rpc('change_fixer_estimate_line', {
        p_request: background.id, p_lease: background.lease_token,
        p_operation_id: operationId, p_operation: params.operation, p_line: String(params.line_id),
        p_revision: params.expected_revision, p_patch: params.patch as Json,
        p_instruction_quote: params.instruction_quote, p_explicit: params.explicit_user_request,
      })
      if (error) return fail(error.message, 409)
      return ok(data)
    },
  },
]

/**
 * The same change asked for twice in one request (a retried tool call) gets the same ID, so
 * the database applies it once. Derived here because Fixer is never asked to invent IDs.
 */
function lineOperationId(requestId: string, params: Record<string, unknown>): string {
  const h = createHash('sha256').update(canonicalJson({
    request: requestId, line: params.line_id, operation: params.operation,
    revision: params.expected_revision, patch: params.patch,
  })).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`
}

/**
 * The importer kept every cost type as its own row sharing a row_number, so a single
 * workbook line reaches here as up to three rows — the same description and quantity
 * with a labor price and a material price. Handing Fixer both halves made one item look
 * like two, so they are put back together before it ever sees them.
 */
function groupWorkbookLines(rows: Record<string, unknown>[]) {
  const groups = new Map<string, Record<string, unknown>[]>()
  for (const row of rows) {
    const key = String(row.row_number ?? row.id)
    const bucket = groups.get(key)
    if (bucket) bucket.push(row)
    else groups.set(key, [row])
  }

  return [...groups.values()].map(group => {
    const first = group[0]
    const costs = mergeCostTypeRows(group.map(r => ({
      cost_type: r.cost_type as string | null,
      unit_cost: r.unit_cost as number,
    })))
    return {
      // Any row of the group identifies it; add_estimate_lines re-reads its siblings.
      line_id:    first.id,
      cost_code:  first.cost_code,
      division:   first.division_name,
      area:       first.area,
      description: first.description,
      uom:        first.uom,
      quantity:   Number(first.quantity),
      labor_cost:    costs.labor_cost,
      material_cost: costs.material_cost,
      sub_cost:      costs.sub_cost,
      unit_cost:  costs.unit_cost,
      markup_pct: Number(first.markup_pct),
    }
  })
}
