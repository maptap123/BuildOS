import { test } from 'vitest'
import assert from 'node:assert/strict'
import { builderRail, moveInTab, notYetAdded, sortOrderChanges, type RailItem } from './builderRail'

// The builder's navy left rail: the Client's page tabs (Home, Proposal, Estimate, Documents, Updates) with
// the items each one shows, then everything the Client can't see under "Hidden" (issue #15).

const item = (id: string, kind: RailItem['kind'], shown: boolean, label = id): RailItem => ({ id, kind, shown, label })

const tab = (rail: ReturnType<typeof builderRail>, key: string) => rail.tabs.find(t => t.key === key)!

test('the rail always lists the page tabs in the Client page order', () => {
  const rail = builderRail([])
  assert.deepEqual(rail.tabs.map(t => t.key), ['home', 'proposal', 'estimate', 'documents', 'updates'])
  assert.deepEqual(rail.tabs.map(t => t.label), ['Home', 'Proposal', 'Estimate', 'Documents', 'Updates'])
  assert.deepEqual(rail.hidden, [])
})

test('shown items land on the tab the Client finds them under', () => {
  const rail = builderRail([
    item('p1', 'proposal', true),
    item('e1', 'estimate', true),
    item('k1', 'contract', true),
    item('c1', 'change_order', true),
    item('u1', 'update', true),
  ])
  assert.deepEqual(tab(rail, 'home').items.map(i => i.id), [])
  assert.deepEqual(tab(rail, 'proposal').items.map(i => i.id), ['p1'])
  assert.deepEqual(tab(rail, 'estimate').items.map(i => i.id), ['e1'])
  assert.deepEqual(tab(rail, 'documents').items.map(i => i.id), ['k1', 'c1'])
  assert.deepEqual(tab(rail, 'updates').items.map(i => i.id), ['u1'])
})

test('hidden items are only in the Hidden list, keeping page order', () => {
  const rail = builderRail([
    item('p1', 'proposal', false),
    item('p2', 'proposal', true),
    item('c1', 'change_order', false),
  ])
  assert.deepEqual(rail.hidden.map(i => i.id), ['p1', 'c1'])
  assert.deepEqual(tab(rail, 'proposal').items.map(i => i.id), ['p2'])
  assert.deepEqual(tab(rail, 'documents').items, [])
})

test('the Updates tab is newest first, as the Client sees it (Updates are posted in page order)', () => {
  const rail = builderRail([item('u1', 'update', true), item('u2', 'update', true), item('u3', 'update', true)])
  assert.deepEqual(tab(rail, 'updates').items.map(i => i.id), ['u3', 'u2', 'u1'])
})

test('the Proposal tab says Proposals when the Client sees more than one', () => {
  const one = builderRail([item('p1', 'proposal', true), item('p2', 'proposal', false)])
  assert.equal(tab(one, 'proposal').label, 'Proposal')
  const two = builderRail([item('p1', 'proposal', true), item('p2', 'proposal', true)])
  assert.equal(tab(two, 'proposal').label, 'Proposals')
})

// Drag to reorder (issue #16): an item moves among the items of its own tab; the rest of the page
// keeps its order. The answer is the whole page's order, which the office saves as sort_order.

test('dragging an item to the top of its tab moves only that tab', () => {
  const items = [
    item('p1', 'proposal', true),
    item('k1', 'contract', true),
    item('e1', 'estimate', true),
    item('h1', 'proposal', false),
    item('p2', 'proposal', true),
  ]
  assert.deepEqual(moveInTab(items, 'p2', 0), ['p2', 'k1', 'e1', 'h1', 'p1'])
})

test('dragging an item down its tab', () => {
  const items = [item('c1', 'change_order', true), item('c2', 'change_order', true), item('k1', 'contract', true)]
  assert.deepEqual(moveInTab(items, 'c1', 2), ['c2', 'k1', 'c1'])
})

test('a move that changes nothing, or of an unknown or hidden item, keeps the order', () => {
  const items = [item('p1', 'proposal', true), item('h1', 'proposal', false), item('p2', 'proposal', true)]
  assert.deepEqual(moveInTab(items, 'p1', 0), ['p1', 'h1', 'p2'])
  assert.deepEqual(moveInTab(items, 'nope', 1), ['p1', 'h1', 'p2'])
  assert.deepEqual(moveInTab(items, 'h1', 0), ['p1', 'h1', 'p2'])
})

// Saving the order: only the items whose place changed are written, and an order that isn't
// exactly this page's items (one missing, one extra, a repeat) is refused.

test('saving a new order writes only the items that moved', () => {
  const current = [{ id: 'a', sort_order: 0 }, { id: 'b', sort_order: 1 }, { id: 'c', sort_order: 2 }]
  assert.deepEqual(sortOrderChanges(current, ['b', 'a', 'c']), [{ id: 'b', sort_order: 0 }, { id: 'a', sort_order: 1 }])
  assert.deepEqual(sortOrderChanges(current, ['a', 'b', 'c']), [])
})

test('gaps and repeats in the old numbering are tidied up', () => {
  const current = [{ id: 'a', sort_order: 3 }, { id: 'b', sort_order: 3 }, { id: 'c', sort_order: 9 }]
  assert.deepEqual(sortOrderChanges(current, ['a', 'b', 'c']), [{ id: 'a', sort_order: 0 }, { id: 'b', sort_order: 1 }, { id: 'c', sort_order: 2 }])
})

// "Not on the page yet": everything in the Lead or Job that can be added, under the tab it would
// go on, with the office action that adds it (always hidden: nothing shows by itself).

test('everything that can be added is listed with the action that adds it', () => {
  const rows = notYetAdded({
    proposals: [{ id: 'pp1', name: 'Option 3', ready: true }, { id: 'pp2', name: 'Option 4', ready: false }],
    contracts: [{ id: 'k1', label: 'Kitchen', status: 'signed' }],
    change_orders: [{ id: 'co1', label: 'CO-001: Add a window', status: 'approved' }],
    estimates: [{ id: 'e1', label: 'Bathroom', status: 'draft' }],
  })
  assert.deepEqual(rows.map(r => [r.tab, r.label, r.note, r.ready, r.add]), [
    ['proposal', 'Proposal: Option 3', null, true, { action: 'add_proposal', proposal_page_id: 'pp1' }],
    ['proposal', 'Proposal: Option 4', 'Not built yet', false, { action: 'add_proposal', proposal_page_id: 'pp2' }],
    ['estimate', 'Estimate: Bathroom', 'No line prices, one total', true, { action: 'add_estimate', estimate_id: 'e1' }],
    ['documents', 'Contract: Kitchen', 'Signed', true, { action: 'add_contract', contract_id: 'k1' }],
    ['documents', 'Change order CO-001: Add a window', 'Approved', true, { action: 'add_change_order', change_order_id: 'co1' }],
  ])
})

test('nothing to add is an empty list', () => {
  assert.deepEqual(notYetAdded({ proposals: [], contracts: [], change_orders: [] }), [])
})

test('an order that is not exactly the page items is refused', () => {
  const current = [{ id: 'a', sort_order: 0 }, { id: 'b', sort_order: 1 }]
  assert.equal(sortOrderChanges(current, ['a']), null)
  assert.equal(sortOrderChanges(current, ['a', 'b', 'x']), null)
  assert.equal(sortOrderChanges(current, ['a', 'a']), null)
})

test('photos and files go on the Documents tab (issue #18)', () => {
  const rail = builderRail([item('a', 'photo', true), item('b', 'file', true), item('c', 'photo', false)])
  assert.deepEqual(tab(rail, 'documents').items.map(i => i.id), ['a', 'b'])
  assert.deepEqual(rail.hidden.map(i => i.id), ['c'])
})
