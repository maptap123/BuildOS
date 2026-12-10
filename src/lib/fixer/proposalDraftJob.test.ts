import { test } from 'vitest'
import assert from 'node:assert/strict'
import { draftPrompt } from './proposalDraftJob'
import { backgroundRefusal } from './requestScope'

const draft = { kind: 'proposal_draft', estimate_id: 'e1' }

test('the full Fixer gets the office note, its draft pass and the project data', () => {
  const prompt = draftPrompt('use the plans from Dec 7th in the job folder', 'req.lease', { files: [{ asset_id: 'a1' }] })
  assert.match(prompt, /use the plans from Dec 7th in the job folder/)
  assert.match(prompt, /"draft_request": "req\.lease"/)
  assert.match(prompt, /list_job_folder/)
  assert.match(prompt, /add_job_file_to_draft/)
  assert.match(prompt, /Never change the\s+Estimate/)
  assert.ok(prompt.endsWith('{"files":[{"asset_id":"a1"}]}'))
})

test('a draft may browse the job folder and copy files in, but never touch Estimate lines', () => {
  assert.equal(backgroundRefusal(draft, 'list_job_folder', {}), null)
  assert.equal(backgroundRefusal(draft, 'add_job_file_to_draft', { item_id: 'x' }), null)
  assert.equal(backgroundRefusal(draft, 'draft_proposal', {}), null)
  assert.notEqual(backgroundRefusal(draft, 'add_estimate_lines', { estimate_id: 'e1' }), null)
  assert.notEqual(backgroundRefusal(draft, 'change_customer_page', {}), null)
})
