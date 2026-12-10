import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { JOB_STATUSES, isJobStatus, jobStatusLabel } from './status'

describe('job statuses', () => {
  test('one list, in the order a job moves through them', () => {
    assert.deepEqual(JOB_STATUSES.map(s => s.value), ['lead', 'presale', 'active', 'warranty', 'closed', 'archived'])
  })

  test('only the six statuses are statuses', () => {
    assert.equal(isJobStatus('warranty'), true)
    assert.equal(isJobStatus('done'), false)
    assert.equal(isJobStatus(undefined), false)
  })

  test('every status has a label', () => {
    assert.equal(jobStatusLabel('presale'), 'Presale')
    assert.equal(jobStatusLabel('warranty'), 'Warranty')
  })
})
