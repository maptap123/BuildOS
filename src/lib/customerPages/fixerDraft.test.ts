import { test } from 'vitest'
import assert from 'node:assert/strict'
import { draftPieces } from './fixerDraft'

const known = { estimateId: 'est-chosen', assetIds: ['a1', 'a2', 'a3'] }

test('a draft always shows the Estimate the office picked, whatever id Fixer wrote', () => {
  const pieces = draftPieces([
    { type: 'intro', title: 'A new bathroom', text: 'Curbless shower.' },
    { type: 'estimate', estimate_id: 'some-other-estimate' },
  ], known)
  assert.ok(!('error' in pieces), JSON.stringify(pieces))
  assert.deepEqual(pieces.filter(p => p.type === 'estimate').map(p => p.type === 'estimate' && p.estimate_id), ['est-chosen'])
})

test('a draft without an Estimate piece gets the picked Estimate right after the intro', () => {
  const pieces = draftPieces([
    { type: 'intro', title: 'Kitchen', text: 'Open it up.' },
    { type: 'notes', title: 'Timing', text: 'Spring.' },
  ], known)
  assert.ok(!('error' in pieces))
  assert.deepEqual(pieces.map(p => p.type), ['intro', 'estimate', 'notes'])
})

test('a draft can only use files the office gave it', () => {
  const result = draftPieces([
    { type: 'gallery', title: 'Renders', asset_ids: ['a1', 'not-supplied'] },
  ], known)
  assert.ok('error' in result)
  assert.match(result.error, /office/i)
})

test('a draft that is not a list of pieces is refused', () => {
  const result = draftPieces('lay it out nicely', known)
  assert.ok('error' in result)
})

test('a draft with two Estimates is refused rather than guessed at', () => {
  const result = draftPieces([{ type: 'estimate' }, { type: 'estimate' }], known)
  assert.ok('error' in result)
})

test('a draft keeps the pieces Fixer laid out, with the office files it picked', () => {
  const pieces = draftPieces([
    { type: 'intro', title: 'Basement', text: 'A family room.' },
    { type: 'gallery', title: 'Today', asset_ids: ['a1', 'a2'] },
    { type: 'floor_plans', title: 'Plan', asset_ids: ['a3'] },
    { type: 'estimate', estimate_id: 'est-chosen' },
    { type: 'included', included: ['Drywall'], not_included: ['Furniture'] },
  ], known)
  assert.ok(!('error' in pieces))
  assert.deepEqual(pieces.map(p => p.type), ['intro', 'gallery', 'floor_plans', 'estimate', 'included'])
  const gallery = pieces[1]
  assert.ok(gallery.type === 'gallery')
  assert.deepEqual(gallery.asset_ids, ['a1', 'a2'])
})
