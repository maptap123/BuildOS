import { test } from 'vitest'
import assert from 'node:assert/strict'
import { backgroundRefusal } from './requestScope'

const estimateRequest = { kind: 'estimate', estimate_id: 'e1' } as const
const draftRequest = { kind: 'proposal_draft', estimate_id: 'e1' } as const

test('a Proposal draft request can never add, read for editing, or change Estimate lines', () => {
  for (const tool of ['add_estimate_lines', 'read_estimate_lines', 'change_estimate_line']) {
    assert.ok(backgroundRefusal(draftRequest, tool, { estimate_id: 'e1' }), tool)
  }
})

test('a Proposal draft request can save its draft and nothing outside its own scope', () => {
  assert.equal(backgroundRefusal(draftRequest, 'draft_proposal', {}), null)
  assert.ok(backgroundRefusal(draftRequest, 'change_customer_page', {}))
  assert.ok(backgroundRefusal(draftRequest, 'find_comparable_estimates', {}))
})

test('an Estimate Builder request keeps its pricing tools and cannot draft Proposals', () => {
  assert.equal(backgroundRefusal(estimateRequest, 'find_line_pricing', {}), null)
  assert.equal(backgroundRefusal(estimateRequest, 'add_estimate_lines', { estimate_id: 'e1' }), null)
  assert.ok(backgroundRefusal(estimateRequest, 'add_estimate_lines', { estimate_id: 'other' }))
  assert.ok(backgroundRefusal(estimateRequest, 'draft_proposal', {}))
})

test('a request made before request kinds existed is an Estimate Builder request', () => {
  assert.equal(backgroundRefusal({ estimate_id: 'e1' }, 'find_line_pricing', {}), null)
  assert.ok(backgroundRefusal({ estimate_id: 'e1' }, 'draft_proposal', {}))
})
