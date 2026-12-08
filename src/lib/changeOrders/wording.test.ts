import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changeOrderClauses, changeOrderSummary } from './wording'

// The money a Homeowner agrees to when signing a Change Order.
// Run: npx tsx --test src/lib/changeOrders/wording.test.ts

test('an addition raises the project total by its amount', () => {
  assert.deepEqual(
    changeOrderSummary({ type: 'additive', amount: 1250.5, contractAmount: 40000, priorChanges: 2000 }),
    { change: 1250.5, previousTotal: 42000, newTotal: 43250.5 },
  )
})

test('a deduction lowers it', () => {
  assert.deepEqual(
    changeOrderSummary({ type: 'deductive', amount: 800, contractAmount: 40000, priorChanges: -300 }),
    { change: -800, previousTotal: 39700, newTotal: 38900 },
  )
})

test('a no-cost change leaves it alone', () => {
  assert.deepEqual(
    changeOrderSummary({ type: 'neutral', amount: 500, contractAmount: 40000, priorChanges: 0 }),
    { change: 0, previousTotal: 40000, newTotal: 40000 },
  )
})

test('with no contract price on file there is no total to show', () => {
  assert.deepEqual(
    changeOrderSummary({ type: 'additive', amount: 100, contractAmount: null, priorChanges: 0 }),
    { change: 100, previousTotal: null, newTotal: null },
  )
})

test('cents never drift', () => {
  assert.equal(changeOrderSummary({ type: 'additive', amount: 0.1, contractAmount: 0.2, priorChanges: 0 }).newTotal, 0.3)
})

const terms = {
  coNumber: 'CO-002',
  title: 'Add a window over the tub',
  description: 'Frame and install one 24x36 window.',
  ownerNames: 'Rosie Swanson-Hall',
  siteAddress: '12 Elm St, Jasper, IN 47546',
  contractSignedAt: '2026-12-07T15:00:00Z',
}

test('an addition says what it adds and that it is paid with the final balance', () => {
  const text = changeOrderClauses({ ...terms, summary: { change: 1250, previousTotal: 42000, newTotal: 43250 } }).join('\n')
  assert.match(text, /Change Order CO-002 changes the Construction Contract between JDC Remodeling, LLC and Rosie Swanson-Hall, signed December 7, 2026,/)
  assert.match(text, /12 Elm St, Jasper, IN 47546/)
  assert.match(text, /adds \$1,250\.00 to the contract price/)
  assert.match(text, /from \$42,000\.00 to \$43,250\.00/)
  assert.match(text, /added to the final balance payment/)
  assert.match(text, /All other terms of the contract stay the same\./)
})

test('a deduction says it takes money off the balance', () => {
  const text = changeOrderClauses({ ...terms, summary: { change: -800, previousTotal: 42000, newTotal: 41200 } }).join('\n')
  assert.match(text, /takes \$800\.00 off the contract price/)
  assert.match(text, /taken off the final balance payment/)
})

test('a no-cost change says the price does not change', () => {
  const text = changeOrderClauses({ ...terms, summary: { change: 0, previousTotal: 42000, newTotal: 42000 } }).join('\n')
  assert.match(text, /does not change the contract price/)
  assert.doesNotMatch(text, /balance payment/)
})

test('without a signed contract on file it refers to the agreement without a date or totals', () => {
  const text = changeOrderClauses({ ...terms, contractSignedAt: null, summary: { change: 100, previousTotal: null, newTotal: null } }).join('\n')
  assert.match(text, /changes the agreement between JDC Remodeling, LLC and Rosie Swanson-Hall for the work at/)
  assert.doesNotMatch(text, /from \$/)
})

test('a title that already ends in a full stop is not doubled', () => {
  const text = changeOrderClauses({ ...terms, title: 'Add window.', description: 'Egress size', summary: { change: 0, previousTotal: null, newTotal: null } }).join('\n')
  assert.match(text, /The change: Add window\. Egress size\./)
})
