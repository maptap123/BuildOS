import { test } from 'vitest'
import assert from 'node:assert/strict'
import { builderRail, type RailItem } from './builderRail'

// The builder's navy left rail: the Client's page tabs (Home, Proposal, Documents, Updates) with
// the items each one shows, then everything the Client can't see under "Hidden" (issue #15).

const item = (id: string, kind: RailItem['kind'], shown: boolean, label = id): RailItem => ({ id, kind, shown, label })

const tab = (rail: ReturnType<typeof builderRail>, key: string) => rail.tabs.find(t => t.key === key)!

test('the rail always lists the four page tabs in the Client page order', () => {
  const rail = builderRail([])
  assert.deepEqual(rail.tabs.map(t => t.key), ['home', 'proposal', 'documents', 'updates'])
  assert.deepEqual(rail.tabs.map(t => t.label), ['Home', 'Proposal', 'Documents', 'Updates'])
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
  assert.deepEqual(tab(rail, 'proposal').items.map(i => i.id), ['p1', 'e1'])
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

test('the Proposal tab says Proposals when the Client sees more than one', () => {
  const one = builderRail([item('p1', 'proposal', true), item('p2', 'proposal', false)])
  assert.equal(tab(one, 'proposal').label, 'Proposal')
  const two = builderRail([item('p1', 'proposal', true), item('e1', 'estimate', true)])
  assert.equal(tab(two, 'proposal').label, 'Proposals')
})
