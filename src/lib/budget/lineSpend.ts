/**
 * What each budget line has really spent, and whether it is over
 * ================================================================
 * Bills come in from QuickBooks already tagged with a JDC trade — the item name reads
 * "16 Elec-Light SI:Subcontract" — but nobody attaches them to a budget line by hand, so
 * `budget_line_id` is almost always null. The budget page used to look only at that link
 * and at a hand-typed Forecast, which meant a trade could be billed far past its budget
 * and still show green. Chenault Fire had $110K of bills and not one of them reached a line.
 *
 * So the budget now matches bills to lines by trade, and a line is over when ANY of these
 * passes its budget:
 *   - the hand-typed Forecast,
 *   - Committed (open POs — the early warning, before the bills land),
 *   - Billed (bills linked to the line, plus unlinked bills in its trade).
 *
 * Committed and Billed are compared with max(), never added: a PO and the bill that pays
 * it are the same money.
 *
 * Matching rules for an unlinked bill:
 *   - its trade is the two-digit number at the start of its QuickBooks item name;
 *   - if exactly one budget line carries that trade, the bill counts on that line;
 *   - if several lines share the trade (a normal estimate import has many "16 Electrical"
 *     lines), the bill can't be pinned to one, so it counts toward the trade group only.
 * A bill linked by hand always stays on the line it was linked to.
 *
 * Bills in a trade with no budget line at all are reported as "unbudgeted" and still count
 * toward the job's total, so the job-level numbers never hide spend.
 *
 * Rejected bills never count. This module is pure — no fetching, no React.
 */
import { DIVISION_NAMES } from '@/lib/estimates/divisions'

export interface SpendLine {
  id: string
  cost_code: string
  phase: string | null
  revised_budget: number
  committed_cost: number
  forecast_cost: number | null
}

export interface SpendActual {
  id: string
  budget_line_id: string | null
  amount: number
  status: string
  qb_item_name?: string | null
}

export interface LineSpend {
  /** Bills counted on this line (hand-linked + matched by trade). */
  billed: number
  /** The bills counted on this line, so the row can list them. */
  billIds: string[]
  /** Ids in billIds that were matched by trade rather than linked by hand. */
  matchedIds: Set<string>
  /** The worst of Forecast, Committed and Billed — what the line is really heading to. */
  projected: number
  over: boolean
}

export interface TradeSpend {
  budget: number
  /** Every bill in the trade, including ones that couldn't be pinned to a single line. */
  billed: number
  committed: number
  projected: number
  over: boolean
}

export interface BudgetSpend {
  byLine: Map<string, LineSpend>
  /** Keyed by two-digit trade, e.g. "16". */
  byTrade: Map<string, TradeSpend>
  /** Unlinked bills whose trade has no budget line at all. */
  unbudgeted: { billed: number; count: number; trades: string[] }
  /** Whole-job heading-to cost: each trade at its worst, plus lines with no trade. */
  totalProjected: number
  /** Every counted bill, budgeted or not. */
  totalBilled: number
}

/** "16 Elec-Light SI:Subcontract" → "16". GL accounts and blanks → null. */
export function tradeOfBill(qbItemName: string | null | undefined): string | null {
  const m = /^(\d{2})\s/.exec((qbItemName ?? '').trim())
  return m && DIVISION_NAMES[m[1]] ? m[1] : null
}

/** "16", "16.1000." or a phase "16 Electrical" → "16". "Buildertrend" → null. */
export function tradeOfLine(line: Pick<SpendLine, 'cost_code' | 'phase'>): string | null {
  for (const s of [line.cost_code, line.phase]) {
    const m = /^(\d{2})(?:$|[.\s])/.exec((s ?? '').trim())
    if (m && DIVISION_NAMES[m[1]]) return m[1]
  }
  return null
}

const counts = (a: SpendActual) => a.status !== 'rejected'

export function computeBudgetSpend(lines: SpendLine[], actuals: SpendActual[]): BudgetSpend {
  const lineIds = new Set(lines.map(l => l.id))
  const linesByTrade = new Map<string, SpendLine[]>()
  for (const l of lines) {
    const t = tradeOfLine(l)
    if (!t) continue
    if (!linesByTrade.has(t)) linesByTrade.set(t, [])
    linesByTrade.get(t)!.push(l)
  }

  const lineBilled = new Map<string, { billed: number; ids: string[]; matched: Set<string> }>()
  const tradeBilled = new Map<string, number>()
  const unbudgeted = { billed: 0, count: 0, trades: new Set<string>() }
  const addToLine = (id: string, a: SpendActual, amt: number, matched: boolean) => {
    const cur = lineBilled.get(id) ?? { billed: 0, ids: [], matched: new Set<string>() }
    cur.billed += amt
    cur.ids.push(a.id)
    if (matched) cur.matched.add(a.id)
    lineBilled.set(id, cur)
  }
  let totalBilled = 0

  for (const a of actuals) {
    if (!counts(a)) continue
    const amt = Number(a.amount) || 0
    totalBilled += amt
    if (a.budget_line_id && lineIds.has(a.budget_line_id)) {
      addToLine(a.budget_line_id, a, amt, false)
      const line = lines.find(l => l.id === a.budget_line_id)!
      const t = tradeOfLine(line)
      if (t) tradeBilled.set(t, (tradeBilled.get(t) ?? 0) + amt)
      continue
    }
    const t = tradeOfBill(a.qb_item_name)
    if (!t) continue
    const candidates = linesByTrade.get(t)
    if (!candidates?.length) {
      unbudgeted.billed += amt
      unbudgeted.count += 1
      unbudgeted.trades.add(t)
      continue
    }
    tradeBilled.set(t, (tradeBilled.get(t) ?? 0) + amt)
    if (candidates.length === 1) addToLine(candidates[0].id, a, amt, true)
  }

  const byLine = new Map<string, LineSpend>()
  for (const l of lines) {
    const b = lineBilled.get(l.id) ?? { billed: 0, ids: [], matched: new Set<string>() }
    const projected = Math.max(l.forecast_cost ?? l.revised_budget, l.committed_cost, b.billed)
    byLine.set(l.id, { billed: b.billed, billIds: b.ids, matchedIds: b.matched, projected, over: projected > l.revised_budget + 0.005 })
  }

  const byTrade = new Map<string, TradeSpend>()
  for (const [t, ls] of linesByTrade) {
    const budget = ls.reduce((s, l) => s + l.revised_budget, 0)
    const committed = ls.reduce((s, l) => s + l.committed_cost, 0)
    const lineProjected = ls.reduce((s, l) => s + byLine.get(l.id)!.projected, 0)
    const billed = tradeBilled.get(t) ?? 0
    const projected = Math.max(lineProjected, committed, billed)
    byTrade.set(t, { budget, billed, committed, projected, over: projected > budget + 0.005 })
  }

  const noTrade = lines.filter(l => !tradeOfLine(l)).reduce((s, l) => s + byLine.get(l.id)!.projected, 0)
  const totalProjected = [...byTrade.values()].reduce((s, t) => s + t.projected, 0) + noTrade + unbudgeted.billed

  return {
    byLine,
    byTrade,
    unbudgeted: { billed: unbudgeted.billed, count: unbudgeted.count, trades: [...unbudgeted.trades].sort() },
    totalProjected,
    totalBilled,
  }
}
