import { test } from 'vitest'
import assert from 'node:assert/strict'
import { estimateOnPage } from './estimateShortcut'

// The Estimate builder's "Add to Customer Page" shortcut (issue #20): what the button offers
// for one Estimate, read from the office's view of the Lead's or Job's Customer Page.

const item = (id: string, ref_id: string, shown: boolean, kind = 'estimate') => ({ id, kind, ref_id, shown })
const page = (items: ReturnType<typeof item>[], addable: string[] = []) => ({
  items, addable: { estimates: addable.map(id => ({ id })) },
})

test('an Estimate not yet on the page can be added', () => {
  assert.deepEqual(estimateOnPage(page([], ['e1']), 'e1'), { state: 'addable' })
})

test('an Estimate already on the page reports whether the Client sees it', () => {
  const p = page([item('i1', 'e1', true), item('i2', 'e2', false)])
  assert.deepEqual(estimateOnPage(p, 'e1'), { state: 'shown', itemId: 'i1' })
  assert.deepEqual(estimateOnPage(p, 'e2'), { state: 'hidden', itemId: 'i2' })
})

test('another kind of item pointing at the same id is not this Estimate', () => {
  assert.deepEqual(estimateOnPage(page([item('i1', 'e1', true, 'contract')], ['e1']), 'e1'), { state: 'addable' })
})

test('an Estimate the page cannot take (voided, or not on this Lead or Job) is unavailable', () => {
  assert.deepEqual(estimateOnPage(page([]), 'e9'), { state: 'unavailable' })
})
