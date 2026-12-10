import { test } from 'vitest'
import assert from 'node:assert/strict'
import { customerView, type CustomerPageData } from './view'

// What the Homeowner may see on their Customer Page, given what the office has done.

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

// ─── Estimates on the page by themselves ───────────────────────────────────────

function withEstimate(): CustomerPageData {
  const p = page()
  p.items.push({ id: 'i9', kind: 'estimate', shown: true, sort_order: 8, ref_id: 'e1' })
  p.estimates = {
    e1: {
      id: 'e1',
      title: 'Kitchen remodel',
      // The Estimate's own display settings turn every price on; the Customer Page ignores them.
      proposal_display: { mode: 'itemized', showUnitPrice: true, showLineTotal: true, showPhaseSubtotals: true },
      lines: [
        { description: 'Paint walls', notes: null, phase: '24 Painting', cost_code: '24.1000', uom: 'SF', quantity: 400, unit_cost: 1, markup_pct: 50, sort_order: 2, client_visible: true },
        { description: 'Remove cabinets', notes: 'Upper and lower', phase: '02 Tear-Out and Demolition', cost_code: '02.2000', uom: 'EA', quantity: 1, unit_cost: 800, markup_pct: 50, sort_order: 1, client_visible: true },
        { description: 'Haul-off', notes: null, phase: '02 Tear-Out and Demolition', cost_code: '02.9000', uom: 'LS', quantity: 1, unit_cost: 200, markup_pct: 50, sort_order: 0, client_visible: true },
        { description: 'Internal contingency', notes: null, phase: '25 Clean-Up', cost_code: '25.0000', uom: 'LS', quantity: 1, unit_cost: 999, markup_pct: 0, sort_order: 3, client_visible: false },
      ],
    },
  }
  return p
}

test('a shown estimate lists its lines under their phases, in cost book order', () => {
  const [e] = customerView(withEstimate()).estimates
  assert.equal(e.title, 'Kitchen remodel')
  assert.deepEqual(e.phases.map(ph => ph.name), ['02 Tear-Out and Demolition', '24 Painting'])
  assert.deepEqual(e.phases[0].lines, [
    { cost_code: '02.9000', description: 'Haul-off', notes: null, quantity: 1, unit: 'LS' },
    { cost_code: '02.2000', description: 'Remove cabinets', notes: 'Upper and lower', quantity: 1, unit: 'EA' },
  ])
})

test('an estimate shows one total and never a line or phase price, whatever its display settings', () => {
  const [e] = customerView(withEstimate()).estimates
  // (200 + 800 + 400) marked up 50%; the line the Client can't see is left out.
  assert.equal(e.total, 2100)
  assert.deepEqual(Object.keys(e).sort(), ['id', 'phases', 'title', 'total'])
  assert.deepEqual(Object.keys(e.phases[0]).sort(), ['lines', 'name'])
  for (const ph of e.phases) {
    for (const line of ph.lines) assert.deepEqual(Object.keys(line).sort(), ['cost_code', 'description', 'notes', 'quantity', 'unit'])
  }
})

test('a line the Client may not see is never listed', () => {
  const [e] = customerView(withEstimate()).estimates
  assert.ok(!e.phases.some(ph => ph.lines.some(l => l.description === 'Internal contingency')))
})

test('a hidden estimate does not appear', () => {
  const p = withEstimate()
  p.items[p.items.length - 1].shown = false
  assert.deepEqual(customerView(p).estimates, [])
})

// ─── The office's order (issue #16) ────────────────────────────────────────────

test('Estimates have their own tab; the Proposal tab holds only Proposals', () => {
  const v = customerView(withEstimate())
  assert.deepEqual(v.proposals.map(x => x.name), ['Option 1'])
  assert.deepEqual(v.estimateTab.map(x => [x.estimate.title, x.forContract]), [['Kitchen remodel', false]])
})

test('a shown Contract puts its Estimate on the Estimate tab, the Client way, even when the Estimate isn’t shown by itself', () => {
  const p = withEstimate()
  p.items.find(i => i.id === 'i9')!.shown = false
  p.items.find(i => i.id === 'i3')!.shown = true
  p.contracts.c1.estimate_id = 'e1'
  const v = customerView(p)
  assert.deepEqual(v.estimateTab.map(x => [x.estimate.title, x.forContract]), [['Kitchen remodel', true]])
  assert.equal(v.estimateTab[0].estimate.total, 2100)

  // Shown by itself too: listed once, marked as the Contract's.
  p.items.find(i => i.id === 'i9')!.shown = true
  assert.deepEqual(customerView(p).estimateTab.map(x => [x.estimate.id, x.forContract]), [['e1', true]])

  // A hidden Contract adds nothing.
  p.items.find(i => i.id === 'i9')!.shown = false
  p.items.find(i => i.id === 'i3')!.shown = false
  assert.deepEqual(customerView(p).estimateTab, [])
})

test('the Documents tab lists the Contract and Change Orders in the office order', () => {
  const p = withChangeOrders()
  p.items.find(i => i.id === 'i3')!.shown = true
  p.items.find(i => i.id === 'i3')!.sort_order = 10
  const v = customerView(p)
  assert.deepEqual(v.documents.map(d => d.kind === 'change_order' ? d.changeOrder.co_number : d.kind), ['CO-001', 'contract'])
})

test('nothing hidden or not offered is in a tab', () => {
  const p = withChangeOrders()
  p.change_orders.co1.status = 'not_offered'
  const v = customerView(p)
  assert.deepEqual(v.documents, [])
  assert.deepEqual(v.proposals.map(x => x.id), ['opt1'])
})

// ─── Proposals built from pieces (issue #19) ───────────────────────────────────

function withPieces(): CustomerPageData {
  const p = withEstimate()
  p.items = p.items.filter(i => i.id !== 'i9')
  p.proposals.opt1.pieces = [
    { id: 'a', type: 'intro', title: 'A curbless shower', text: 'The tub comes out.' },
    { id: 'b', type: 'gallery', title: 'Renders', asset_ids: ['r1', 'other-proposals-photo', 'missing', 'r2'] },
    { id: 'c', type: 'video', title: 'Walkthrough', asset_id: null },
    { id: 'd', type: 'floor_plans', title: '', asset_ids: ['f1'] },
    { id: 'e', type: 'estimate', estimate_id: 'e1' },
    { id: 'f', type: 'included', included: ['Tile'], not_included: [] },
    { id: 'g', type: 'notes', title: 'Notes', text: '   ' },
  ]
  p.proposal_assets = {
    r1: { id: 'r1', page_id: 'opt1', url: 'https://x/r1.jpg', mime_type: 'image/jpeg', caption: 'Shower', file_name: 'r1.jpg' },
    r2: { id: 'r2', page_id: 'opt1', url: 'https://x/r2.jpg', mime_type: 'image/jpeg', caption: null, file_name: 'r2.jpg' },
    f1: { id: 'f1', page_id: 'opt1', url: 'https://x/plan.pdf', mime_type: 'application/pdf', caption: null, file_name: 'Plan.pdf' },
    'other-proposals-photo': { id: 'other-proposals-photo', page_id: 'opt2', url: 'https://x/o.jpg', mime_type: 'image/jpeg', caption: null, file_name: 'o.jpg' },
  }
  return p
}

test('a Proposal built from pieces shows its pieces in order, leaving out empty ones', () => {
  const [prop] = customerView(withPieces()).proposals
  assert.deepEqual(prop.pieces?.map(x => x.type), ['intro', 'gallery', 'floor_plans', 'estimate', 'included'])
})

test('a piece shows only this Proposal’s own files', () => {
  const [prop] = customerView(withPieces()).proposals
  const gallery = prop.pieces!.find(x => x.type === 'gallery')
  assert.deepEqual(gallery, { type: 'gallery', title: 'Renders', photos: [{ url: 'https://x/r1.jpg', caption: 'Shower' }, { url: 'https://x/r2.jpg', caption: null }], files: [] })
  const plans = prop.pieces!.find(x => x.type === 'floor_plans')
  assert.deepEqual(plans, { type: 'floor_plans', title: '', files: [{ url: 'https://x/plan.pdf', caption: null, name: 'Plan.pdf', image: false }] })
})

test('the Estimate inside a Proposal is the Client layout: one total, no line prices', () => {
  const [prop] = customerView(withPieces()).proposals
  const piece = prop.pieces!.find(x => x.type === 'estimate')
  assert.ok(piece && piece.type === 'estimate')
  assert.equal(piece.estimate.total, 2100)
  assert.deepEqual(Object.keys(piece.estimate).sort(), ['id', 'phases', 'title', 'total'])
})

test('an Estimate piece pointing at an Estimate not on this Lead or Job shows nothing', () => {
  const p = withPieces()
  p.proposals.opt1.pieces = [{ id: 'e', type: 'estimate', estimate_id: 'someone-elses' }]
  assert.deepEqual(customerView(p).proposals[0].pieces, [])
})

test('a voided Estimate never shows, by itself or inside a Proposal', () => {
  const alone = withEstimate()
  alone.estimates!.e1.status = 'voided'
  const v = customerView(alone)
  assert.deepEqual(v.estimates, [])
  assert.deepEqual(v.estimateTab, [])
  const inside = withPieces()
  inside.estimates!.e1.status = 'voided'
  assert.ok(customerView(inside).proposals[0].pieces!.every(x => x.type !== 'estimate'))
})

test('an old-style Proposal has no pieces and still shows', () => {
  const v = customerView(page())
  assert.equal(v.proposals[0].pieces, null)
  assert.equal(v.proposals[0].public_token, 'tok1')
})

// ─── Photos and files (issue #18) ───────────────────────────────────────────

function withMedia(): CustomerPageData {
  const p = page()
  p.items.push(
    { id: 'm1', kind: 'file', shown: true, sort_order: 20, ref_id: 'f1' },
    { id: 'm2', kind: 'photo', shown: true, sort_order: 21, ref_id: 'ph1' },
    { id: 'm3', kind: 'photo', shown: false, sort_order: 22, ref_id: 'ph2' },
  )
  p.media = {
    f1: { id: 'f1', kind: 'file', name: 'Floor plan.pdf', mime: 'application/pdf', caption: null },
    ph1: { id: 'ph1', kind: 'photo', name: 'Kitchen before.jpg', mime: 'image/jpeg', caption: 'Before' },
    ph2: { id: 'ph2', kind: 'photo', name: 'Not picked yet.jpg', mime: 'image/jpeg', caption: null },
  }
  return p
}

test('shown photos and files are on the Documents tab in the office order', () => {
  const v = customerView(withMedia())
  assert.deepEqual(v.documents.map(d => d.kind === 'photo' ? d.photo.name : d.kind === 'file' ? d.file.name : d.kind), ['Floor plan.pdf', 'Kitchen before.jpg'])
  assert.deepEqual(v.photos.map(x => x.id), ['ph1'])
  assert.deepEqual(v.files.map(x => x.id), ['f1'])
})

test('only photos and files the office shows may be served', () => {
  const v = customerView(withMedia())
  assert.ok(v.allowsMedia('f1'))
  assert.ok(v.allowsMedia('ph1'))
  assert.ok(!v.allowsMedia('ph2'), 'added but hidden')
  assert.ok(!v.allowsMedia('some-job-folder-file'), 'never picked')
})

test('a PDF put in a gallery still reaches the Client, as a file link', () => {
  const p = withPieces()
  p.proposals.opt1.pieces = [{ id: 'b', type: 'gallery', title: 'Renderings', asset_ids: ['f1'] }]
  const [prop] = customerView(p).proposals
  assert.deepEqual(prop.pieces, [{ type: 'gallery', title: 'Renderings', photos: [], files: [{ url: 'https://x/plan.pdf', caption: null, name: 'Plan.pdf' }] }])
})

test('a tab the office turned off takes everything on it out of the Client\u2019s sight', () => {
  const p = withChangeOrders()
  p.items.find(i => i.id === 'i3')!.shown = true
  assert.ok(customerView(p).attention.length > 0)
  p.hidden_tabs = ['documents']
  const v = customerView(p)
  assert.deepEqual(v.hiddenTabs, ['documents'])
  assert.equal(v.contract, null)
  assert.deepEqual(v.changeOrders, [])
  assert.deepEqual(v.documents, [])
  assert.deepEqual(v.attention, [])
  // The other tabs are untouched.
  assert.deepEqual(v.proposals.map(x => x.id), ['opt1'])
})

test('turning the Estimate tab off hides the Contract\u2019s Estimate too, but not the Contract', () => {
  const p = withEstimate()
  p.items.find(i => i.id === 'i3')!.shown = true
  p.contracts.c1.estimate_id = 'e1'
  p.hidden_tabs = ['estimate']
  const v = customerView(p)
  assert.deepEqual(v.estimateTab, [])
  assert.deepEqual(v.estimates, [])
  assert.equal(v.contract?.id, 'c1')
})

test('the Home photo the office picked is served even while the photo itself stays hidden', () => {
  const p = page()
  p.media = { m1: { id: 'm1', kind: 'photo', name: 'house.jpg', mime: 'image/jpeg', caption: null }, f1: { id: 'f1', kind: 'file', name: 'Layout.pdf', mime: 'application/pdf', caption: null } }
  p.items.push({ id: 'i7', kind: 'photo', shown: false, sort_order: 6, ref_id: 'm1' })
  assert.equal(customerView(p).homePhoto, null)
  assert.equal(customerView(p).allowsMedia('m1'), false)
  p.home_media_id = 'm1'
  const v = customerView(p)
  assert.equal(v.homePhoto?.id, 'm1')
  assert.equal(v.allowsMedia('m1'), true)
  assert.deepEqual(v.photos, [])
  // A file can't be the Home photo.
  p.home_media_id = 'f1'
  assert.equal(customerView(p).homePhoto, null)
  assert.equal(customerView(p).allowsMedia('f1'), false)
})
