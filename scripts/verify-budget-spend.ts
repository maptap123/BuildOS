/**
 * Budget lines: bills matched by trade, and over-budget from bills/POs
 * =====================================================================
 *   npx tsx scripts/verify-budget-spend.ts
 *
 * Pure and offline. Covers the Chenault Fire case: $110K of QuickBooks bills, every one
 * tagged with a trade, none linked to a budget line, and the budget page showing green.
 */
import assert from 'node:assert/strict'
import { computeBudgetSpend, tradeOfBill, tradeOfLine, type SpendLine, type SpendActual } from '../src/lib/budget/lineSpend'

const line = (id: string, cost_code: string, budget: number, extra: Partial<SpendLine> = {}): SpendLine => ({
  id, cost_code, phase: null, revised_budget: budget, committed_cost: 0, forecast_cost: budget, ...extra,
})
const bill = (id: string, amount: number, qb_item_name: string | null, extra: Partial<SpendActual> = {}): SpendActual => ({
  id, amount, qb_item_name, budget_line_id: null, status: 'approved', ...extra,
})

let n = 0
const test = (name: string, fn: () => void) => { fn(); n++; console.log(`  ✓ ${name}`) }

console.log('trade parsing')
test('bill trade from QuickBooks item', () => {
  assert.equal(tradeOfBill('16 Elec-Light SI:Subcontract'), '16')
  assert.equal(tradeOfBill('04 Concrete SI:Material'), '04')
  assert.equal(tradeOfBill('Debris Removal'), null)
  assert.equal(tradeOfBill('6090 Building Supplies'), null)
  assert.equal(tradeOfBill('99 Nothing'), null)
  assert.equal(tradeOfBill(null), null)
})
test('line trade from cost code or phase', () => {
  assert.equal(tradeOfLine({ cost_code: '16', phase: null }), '16')
  assert.equal(tradeOfLine({ cost_code: '16.1000.', phase: null }), '16')
  assert.equal(tradeOfLine({ cost_code: 'Buildertrend', phase: '24 Painting' }), '24')
  assert.equal(tradeOfLine({ cost_code: 'Buildertrend', phase: 'Buildertrend Flat Rate' }), null)
  assert.equal(tradeOfLine({ cost_code: '160', phase: null }), null)
})

console.log('matching')
test('unlinked bill lands on the only line in its trade and turns it red', () => {
  const s = computeBudgetSpend([line('elec', '16', 20_000)], [bill('b1', 14_000, '16 Elec-Light SI:Subcontract'), bill('b2', 7_000, '16 Elec-Light SI:Material')])
  const l = s.byLine.get('elec')!
  assert.equal(l.billed, 21_000)
  assert.deepEqual(l.billIds, ['b1', 'b2'])
  assert.ok(l.matchedIds.has('b1'))
  assert.equal(l.projected, 21_000)
  assert.equal(l.over, true)
})
test('under budget stays green', () => {
  const s = computeBudgetSpend([line('elec', '16', 20_000)], [bill('b1', 14_000, '16 Elec-Light SI:Subcontract')])
  assert.equal(s.byLine.get('elec')!.over, false)
  assert.equal(s.byLine.get('elec')!.projected, 20_000) // forecast still the higher number
})
test('several lines in one trade: bill counts on the trade, not a guessed line', () => {
  const s = computeBudgetSpend(
    [line('a', '16.1000.', 5_000), line('b', '16.1150.', 5_000)],
    [bill('b1', 12_000, '16 Elec-Light SI:Subcontract')],
  )
  assert.equal(s.byLine.get('a')!.billed, 0)
  assert.equal(s.byLine.get('b')!.billed, 0)
  const t = s.byTrade.get('16')!
  assert.equal(t.billed, 12_000)
  assert.equal(t.over, true)
})
test('hand-linked bill stays on its line, even with a different trade code', () => {
  const s = computeBudgetSpend(
    [line('door', 'Buildertrend', 1_100, { phase: 'Buildertrend Flat Rate' }), line('ext', '12', 18_000)],
    [bill('b1', 3_000, '12 Door-Trim SI:Material', { budget_line_id: 'door' })],
  )
  assert.equal(s.byLine.get('door')!.billed, 3_000)
  assert.equal(s.byLine.get('door')!.over, true)
  assert.equal(s.byLine.get('ext')!.billed, 0)
})
test('bill linked to a line that no longer exists falls back to trade matching', () => {
  const s = computeBudgetSpend([line('elec', '16', 1_000)], [bill('b1', 2_000, '16 Elec SI', { budget_line_id: 'gone' })])
  assert.equal(s.byLine.get('elec')!.billed, 2_000)
})
test('rejected bills never count', () => {
  const s = computeBudgetSpend([line('elec', '16', 1_000)], [bill('b1', 5_000, '16 Elec SI', { status: 'rejected' })])
  assert.equal(s.byLine.get('elec')!.billed, 0)
  assert.equal(s.byLine.get('elec')!.over, false)
  assert.equal(s.totalBilled, 0)
})
test('bills in a trade with no budget line are reported, and still count toward the job', () => {
  const s = computeBudgetSpend([line('elec', '16', 1_000)], [bill('b1', 400, '03 Excavation SI:Subcontract'), bill('b2', 50, 'Debris Removal')])
  assert.deepEqual(s.unbudgeted, { billed: 400, count: 1, trades: ['03'] })
  assert.equal(s.totalProjected, 1_400)
  assert.equal(s.totalBilled, 450)
})

console.log('early warning')
test('a PO past budget turns the line red before any bill lands', () => {
  const s = computeBudgetSpend([line('hvac', '15', 14_000, { committed_cost: 16_500 })], [])
  assert.equal(s.byLine.get('hvac')!.over, true)
  assert.equal(s.byLine.get('hvac')!.projected, 16_500)
})
test('PO and the bill that pays it are not double-counted', () => {
  const s = computeBudgetSpend([line('hvac', '15', 14_000, { committed_cost: 10_000 })], [bill('b1', 10_000, '15 HVAC SI:Subcontract')])
  assert.equal(s.byLine.get('hvac')!.projected, 14_000)
  assert.equal(s.byLine.get('hvac')!.over, false)
})
test('a hand-raised forecast still flags', () => {
  const s = computeBudgetSpend([line('paint', '24', 10_000, { forecast_cost: 12_000 })], [])
  assert.equal(s.byLine.get('paint')!.over, true)
})
test('pennies of float noise are not "over"', () => {
  const s = computeBudgetSpend([line('x', '24', 0.3)], [bill('a', 0.1, '24 Paint'), bill('b', 0.2, '24 Paint')])
  assert.equal(s.byLine.get('x')!.over, false)
})

console.log(`\n${n} passed`)
