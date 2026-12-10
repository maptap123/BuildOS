import { test } from 'vitest'
import assert from 'node:assert/strict'
import { cleanPieces, estimateOfPieces, movePiece, newPiece, piecesProblem } from './proposalPieces'

// A Proposal built from pieces (issue #19, docs/adr/0003): what the office (or Fixer) may save.

test('keeps each kind of piece, in order, with only its own fields', () => {
  const pieces = cleanPieces([
    { id: 'a', type: 'intro', title: 'A curbless shower', text: 'The tub comes out.', html: '<script>x</script>' },
    { id: 'b', type: 'gallery', title: 'Renders', asset_ids: ['r1', 'r2'] },
    { id: 'c', type: 'video', title: 'Walkthrough', asset_id: 'v1' },
    { id: 'd', type: 'floor_plans', title: 'Floor plans', asset_ids: ['f1'] },
    { id: 'e', type: 'estimate', estimate_id: 'est1', unit_cost: 99 },
    { id: 'f', type: 'included', included: ['Tile', ' '], not_included: ['Paint'] },
    { id: 'g', type: 'notes', title: 'Notes', text: 'Valid 30 days.' },
  ])
  assert.deepEqual(pieces, [
    { id: 'a', type: 'intro', title: 'A curbless shower', text: 'The tub comes out.' },
    { id: 'b', type: 'gallery', title: 'Renders', asset_ids: ['r1', 'r2'] },
    { id: 'c', type: 'video', title: 'Walkthrough', asset_id: 'v1' },
    { id: 'd', type: 'floor_plans', title: 'Floor plans', asset_ids: ['f1'] },
    { id: 'e', type: 'estimate', estimate_id: 'est1' },
    { id: 'f', type: 'included', included: ['Tile'], not_included: ['Paint'] },
    { id: 'g', type: 'notes', title: 'Notes', text: 'Valid 30 days.' },
  ])
})

test('drops unknown kinds and anything that is not a piece', () => {
  assert.deepEqual(cleanPieces([{ id: 'x', type: 'html', html: '<b>hi</b>' }, 'text', null]), [])
  assert.equal(cleanPieces('nope'), null)
})

test('a Proposal has at most one Estimate: it decides the Contract', () => {
  assert.throws(() => cleanPieces([
    { id: 'e1', type: 'estimate', estimate_id: 'est1' },
    { id: 'e2', type: 'estimate', estimate_id: 'est2' },
  ]), /one Estimate/)
  assert.equal(estimateOfPieces([{ id: 'a', type: 'intro', title: '', text: '' }, { id: 'e', type: 'estimate', estimate_id: 'est2' }]), 'est2')
  assert.equal(estimateOfPieces([]), null)
})

test('pieces without an id get one, and ids stay unique', () => {
  const pieces = cleanPieces([{ type: 'notes', text: 'a' }, { id: 'n', type: 'notes', text: 'b' }, { id: 'n', type: 'notes', text: 'c' }])!
  const ids = pieces.map(p => p.id)
  assert.equal(new Set(ids).size, 3)
  assert.ok(ids.every(Boolean))
})

test('a piece may only point at this Proposal’s files and an Estimate on this Lead or Job', () => {
  const known = { assetIds: ['r1', 'v1'], estimateIds: ['est1'] }
  assert.equal(piecesProblem([{ id: 'b', type: 'gallery', title: '', asset_ids: ['r1'] }, { id: 'e', type: 'estimate', estimate_id: 'est1' }], known), null)
  assert.match(piecesProblem([{ id: 'b', type: 'gallery', title: '', asset_ids: ['r1', 'zz'] }], known)!, /file/)
  assert.match(piecesProblem([{ id: 'c', type: 'video', title: '', asset_id: 'zz' }], known)!, /file/)
  assert.match(piecesProblem([{ id: 'e', type: 'estimate', estimate_id: 'other' }], known)!, /Estimate/)
  // An Estimate piece not filled in yet is fine: it shows nothing until one is picked.
  assert.equal(piecesProblem([{ id: 'e', type: 'estimate', estimate_id: null }], known), null)
})

test('move a piece up or down, and a new piece starts empty', () => {
  const pieces = [newPiece('intro', 'a'), newPiece('gallery', 'b'), newPiece('notes', 'c')]
  assert.deepEqual(movePiece(pieces, 'c', 0).map(p => p.id), ['c', 'a', 'b'])
  assert.deepEqual(movePiece(pieces, 'a', 9).map(p => p.id), ['b', 'c', 'a'])
  assert.deepEqual(newPiece('gallery', 'g'), { id: 'g', type: 'gallery', title: '', asset_ids: [] })
})
