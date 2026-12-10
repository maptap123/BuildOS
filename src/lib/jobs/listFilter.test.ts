import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { matchesJobSearch, sameMembers, toggled } from './listFilter'

const job = { name: 'Bryant Bathroom', client_name: 'Kim Bryant', job_number: 'JDC-2026-301' }

describe('job list filter', () => {
  test('search matches name, client or job number, ignoring case', () => {
    assert.equal(matchesJobSearch(job, 'bath'), true)
    assert.equal(matchesJobSearch(job, 'KIM'), true)
    assert.equal(matchesJobSearch(job, '301'), true)
    assert.equal(matchesJobSearch(job, 'kitchen'), false)
  })

  test('blank search matches everything, and a job with no client still matches by name', () => {
    assert.equal(matchesJobSearch(job, '  '), true)
    assert.equal(matchesJobSearch({ ...job, client_name: null }, 'bry'), true)
  })

  test('saved defaults compare as sets', () => {
    assert.equal(sameMembers(['active', 'presale'], ['presale', 'active']), true)
    assert.equal(sameMembers(['active'], ['active', 'lead']), false)
  })

  test('toggling adds a missing item and removes a present one', () => {
    assert.deepEqual(toggled(['a'], 'b'), ['a', 'b'])
    assert.deepEqual(toggled(['a', 'b'], 'a'), ['b'])
  })
})
