import { test } from 'node:test'
import assert from 'node:assert/strict'
import { customerView, type CustomerPageData } from './view'

// What the Homeowner may see on their Customer Page, given what the office has done.
// Run: npx tsx --test src/lib/customerPages/view.test.ts

function page(): CustomerPageData {
  return {
    items: [
      { id: 'i1', kind: 'proposal', shown: true, sort_order: 0, ref_id: 'opt1' },
      { id: 'i2', kind: 'proposal', shown: false, sort_order: 1, ref_id: 'opt2' },
      { id: 'i3', kind: 'contract', shown: false, sort_order: 2, ref_id: 'c1' },
      { id: 'i4', kind: 'update', shown: true, sort_order: 3, ref_id: 'u1' },
      { id: 'i5', kind: 'update', shown: false, sort_order: 4, ref_id: 'u2' },
      { id: 'i6', kind: 'update', shown: true, sort_order: 5, ref_id: 'u3' },
    ],
    proposals: {
      opt1: { id: 'opt1', name: 'Option 1', public_token: 'tok1' },
      opt2: { id: 'opt2', name: 'Option 2', public_token: 'tok2' },
    },
    contracts: { c1: { id: 'c1', status: 'draft', ready: true } },
    updates: {
      u1: { id: 'u1', body: 'Demo done', posted_at: '2026-12-01T12:00:00Z', photo_ids: ['p1'] },
      u2: { id: 'u2', body: 'Hidden one', posted_at: '2026-12-03T12:00:00Z', photo_ids: ['p2'] },
      u3: { id: 'u3', body: 'Tile set', posted_at: '2026-12-05T12:00:00Z', photo_ids: [] },
    },
    change_orders: {},
    chosen_proposal_page_id: null,
  }
}

test('hidden items never appear', () => {
  const v = customerView(page())
  assert.deepEqual(v.proposals.map(p => p.name), ['Option 1'])
  assert.equal(v.contract, null)
  assert.ok(!v.updates.some(u => u.body === 'Hidden one'))
})

test('updates are newest first', () => {
  assert.deepEqual(customerView(page()).updates.map(u => u.body), ['Tile set', 'Demo done'])
})

test('a hidden contract asks nothing of the Homeowner', () => {
  assert.deepEqual(customerView(page()).attention, [])
})

test('a shown, unsigned, ready contract needs their attention', () => {
  const p = page()
  p.items[2].shown = true
  const v = customerView(p)
  assert.equal(v.contract?.id, 'c1')
  assert.deepEqual(v.attention, [{ kind: 'sign_contract', text: 'Sign your contract' }])
})

test('a signed contract no longer needs their attention', () => {
  const p = page()
  p.items[2].shown = true
  p.contracts.c1.status = 'signed'
  assert.deepEqual(customerView(p).attention, [])
  assert.equal(customerView(p).contract?.status, 'signed')
})

test('a contract still being prepared is not offered and asks nothing', () => {
  const p = page()
  p.items[2].shown = true
  p.contracts.c1.ready = false
  const v = customerView(p)
  assert.equal(v.contract, null)
  assert.deepEqual(v.attention, [])
})

test('only photos on shown Updates may be served', () => {
  const v = customerView(page())
  assert.ok(v.allowsPhoto('p1'))
  assert.ok(!v.allowsPhoto('p2'), 'photo on a hidden Update')
  assert.ok(!v.allowsPhoto('some-daily-log-photo'), 'a photo nobody picked')
})

test('the chosen option is marked but the others stay as they are', () => {
  const p = page()
  p.items[1].shown = true
  p.chosen_proposal_page_id = 'opt2'
  const v = customerView(p)
  assert.deepEqual(v.proposals.map(x => [x.name, x.chosen]), [['Option 1', false], ['Option 2', true]])
})

test('an item whose record is gone is skipped', () => {
  const p = page()
  delete p.proposals.opt1
  assert.deepEqual(customerView(p).proposals, [])
})

// ─── Change Orders ─────────────────────────────────────────────────────────────

function withChangeOrders(): CustomerPageData {
  const p = page()
  p.items.push(
    { id: 'i7', kind: 'change_order', shown: true, sort_order: 6, ref_id: 'co1' },
    { id: 'i8', kind: 'change_order', shown: false, sort_order: 7, ref_id: 'co2' },
  )
  p.change_orders = {
    co1: { id: 'co1', co_number: 'CO-001', title: 'Add a window', status: 'awaiting' },
    co2: { id: 'co2', co_number: 'CO-002', title: 'Hidden change', status: 'awaiting' },
  }
  return p
}

test('a shown change order waiting for a signature needs their attention', () => {
  const v = customerView(withChangeOrders())
  assert.deepEqual(v.changeOrders.map(c => c.co_number), ['CO-001'])
  assert.deepEqual(v.attention, [{ kind: 'sign_change_order', text: 'Sign change order CO-001: Add a window', ref_id: 'co1' }])
})

test('a draft or voided change order is never offered, even when shown', () => {
  const p = withChangeOrders()
  p.change_orders.co1.status = 'not_offered'
  const v = customerView(p)
  assert.deepEqual(v.changeOrders, [])
  assert.deepEqual(v.attention, [])
})

test('signed, office-approved and declined change orders stay visible but ask nothing', () => {
  for (const status of ['signed', 'approved', 'declined'] as const) {
    const p = withChangeOrders()
    p.change_orders.co1.status = status
    const v = customerView(p)
    assert.deepEqual(v.changeOrders.map(c => c.status), [status])
    assert.deepEqual(v.attention, [])
  }
})
