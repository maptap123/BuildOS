import { test } from 'vitest'
import assert from 'node:assert/strict'
import { attentionHref, heroImageFrom, homeTiles, openTab, pickTab, tabHref, tabsFor } from './layout'
import type { CustomerView } from './view'

// How the Client's page is laid out: which tab is open, where each link goes.

test('the tab comes from the link, and anything unknown opens Home', () => {
  assert.equal(pickTab('documents'), 'documents')
  assert.equal(pickTab('updates'), 'updates')
  assert.equal(pickTab('proposal'), 'proposal')
  assert.equal(pickTab(undefined), 'home')
  assert.equal(pickTab('admin'), 'home')
  assert.equal(pickTab(['updates', 'home']), 'updates')
})

test('a "Needs you" item opens the Documents tab at the thing to sign', () => {
  assert.equal(attentionHref({ kind: 'sign_contract', text: 'Sign your contract' }), '?tab=documents#contract')
  assert.equal(
    attentionHref({ kind: 'sign_change_order', text: 'Sign change order CO-001: Add a window', ref_id: 'co9' }),
    '?tab=documents#co-co9',
  )
})

test('the photo hero is the Proposal’s first web image; inline images and none mean the navy hero', () => {
  const rosie = `<html><body><img class="logo" src="data:image/png;base64,AAAA">
    <img alt="Shower" src="https://x.supabase.co/storage/v1/object/public/proposal-assets/a/render.jpg">
    <img src='https://x.supabase.co/second.jpg'></body></html>`
  assert.equal(heroImageFrom(rosie), 'https://x.supabase.co/storage/v1/object/public/proposal-assets/a/render.jpg')
  assert.equal(heroImageFrom(`<img src='https://x.co/a.png'>`), 'https://x.co/a.png')
  assert.equal(heroImageFrom('<img src="data:image/jpeg;base64,/9j/">'), null)
  assert.equal(heroImageFrom('<h1>No pictures</h1>'), null)
  assert.equal(heroImageFrom(null), null)
})

function view(over: Partial<CustomerView> = {}): CustomerView {
  return { hiddenTabs: [], homePhoto: null, attention: [], proposals: [], contract: null, updates: [], changeOrders: [], estimates: [], photos: [], files: [], estimateTab: [], documents: [], allowsPhoto: () => false, allowsMedia: () => false, ...over }
}
const option2 = { id: 'opt2', name: 'Option 2', public_token: 't2', chosen: true, pieces: null }
const option1 = { id: 'opt1', name: 'Option 1', public_token: 't1', chosen: false, pieces: null }
const estimate = { id: 'e1', title: 'Kitchen estimate', phases: [], total: 48871.77 }

test('the tab bar: Proposal(s), and an Estimate tab only when there is an Estimate to show', () => {
  const labels = (v: CustomerView) => tabsFor(v).map(t => t.label)
  assert.deepEqual(labels(view()), ['Home', 'Proposal', 'Documents', 'Updates'])
  assert.deepEqual(labels(view({ proposals: [option2, option1] })), ['Home', 'Proposals', 'Documents', 'Updates'])
  const one = { estimate, forContract: true }
  assert.deepEqual(labels(view({ proposals: [option2], estimateTab: [one] })), ['Home', 'Proposal', 'Estimate', 'Documents', 'Updates'])
  assert.deepEqual(labels(view({ estimateTab: [one, { estimate: { ...estimate, id: 'e2' }, forContract: false }] })), ['Home', 'Proposal', 'Estimates', 'Documents', 'Updates'])
  assert.deepEqual(tabsFor(view({ estimateTab: [one] })).map(t => t.tab), ['home', 'proposal', 'estimate', 'documents', 'updates'])
  assert.equal(pickTab('estimate'), 'estimate')
})

test('Home tiles sum up each tab', () => {
  const empty = homeTiles(view())
  assert.deepEqual(empty.map(t => [t.tab, t.title]), [['proposal', 'Coming soon'], ['documents', 'Nothing yet'], ['updates', 'None yet']])

  const [proposal, documents, updates] = homeTiles(view({
    proposals: [option1, option2],
    contract: { id: 'c1', status: 'draft', ready: true },
    changeOrders: [{ id: 'co1', co_number: 'CO-001', title: 'Window', status: 'awaiting' }],
    updates: [
      { id: 'u2', body: 'Tile is in', posted_at: '2026-12-09T15:00:00Z', photo_ids: [] },
      { id: 'u1', body: 'Demo done', posted_at: '2026-12-01T15:00:00Z', photo_ids: [] },
    ],
  }))
  assert.deepEqual(proposal, { tab: 'proposal', label: 'Proposals', title: '2 options', detail: 'You picked Option 2' })
  assert.deepEqual(documents, { tab: 'documents', label: 'Documents', title: 'Contract', detail: 'Ready to sign · 1 change order' })
  assert.deepEqual(updates, { tab: 'updates', label: 'Updates', title: '2 updates', detail: 'Latest Dec 9' })

  const [, justEstimate, signed] = homeTiles(view({ estimateTab: [{ estimate, forContract: true }], contract: { id: 'c1', status: 'signed', ready: false } }))
  assert.deepEqual(justEstimate, { tab: 'estimate', label: 'Estimate', title: 'Kitchen estimate', detail: '$48,871.77' })
  assert.equal(signed.detail, 'Signed')
})

test('Home is the page itself; other tabs add ?tab=', () => {
  assert.equal(tabHref('home'), '?')
  assert.equal(tabHref('updates'), '?tab=updates')
})

test('the Documents tile counts files and photos when there is no contract yet (issue #18)', () => {
  const plan = { id: 'f1', kind: 'file' as const, name: 'Floor plan.pdf', mime: 'application/pdf', caption: null }
  const photo = { id: 'p1', kind: 'photo' as const, name: 'a.jpg', mime: null, caption: null }
  const docs = homeTiles(view({ files: [plan], photos: [photo, { ...photo, id: 'p2' }] })).find(t => t.tab === 'documents')!
  assert.equal(docs.title, 'Files and photos')
  assert.equal(docs.detail, '1 file · 2 photos')
})

test('a tab the office turned off is gone from the bar and Home, and its link opens Home', () => {
  const v = view({ hiddenTabs: ['proposal', 'updates'], estimateTab: [{ estimate, forContract: false }] })
  assert.deepEqual(tabsFor(v).map(t => t.tab), ['home', 'estimate', 'documents'])
  assert.deepEqual(homeTiles(v).map(t => t.tab), ['estimate', 'documents'])
  assert.equal(openTab('proposal', v), 'home')
  assert.equal(openTab('documents', v), 'documents')
})
