// Draft with Fixer (issue #21): the office drops in photos, renders and plans, picks an Estimate
// and writes a few sentences; Fixer lays out a draft Proposal from pieces. These rules hold in
// code, whatever Fixer writes:
// - the only Estimate in the draft is the one the office picked (by id; its lines are never touched),
// - the only files are the ones the office gave the draft,
// - the draft is saved hidden (the draft_proposal tool refuses a Proposal that is shown).
import { cleanPieces, newPiece, piecesProblem, type Piece } from './proposalPieces'

export interface DraftLimits {
  /** The Estimate the office picked. */
  estimateId: string
  /** The files the office gave this draft (the draft Proposal's own files). */
  assetIds: readonly string[]
}

/** The pieces Fixer may save on a draft, or why not. */
export function draftPieces(input: unknown, limits: DraftLimits): Piece[] | { error: string } {
  let pieces: Piece[] | null
  try { pieces = cleanPieces(input) } catch (e) {
    return { error: e instanceof Error ? e.message : 'Those pieces can’t be saved.' }
  }
  if (!pieces) return { error: 'pieces must be a list of pieces (intro, gallery, video, floor_plans, estimate, included, notes).' }
  // The Estimate is the office's pick, by id. Fixer can't swap it for another or leave it out.
  pieces = pieces.map(p => (p.type === 'estimate' ? { ...p, estimate_id: limits.estimateId } : p))
  if (!pieces.some(p => p.type === 'estimate')) {
    const at = pieces.findIndex(p => p.type === 'intro') + 1
    pieces.splice(at, 0, { ...newPiece('estimate'), estimate_id: limits.estimateId } as Piece)
  }
  const problem = piecesProblem(pieces, { assetIds: limits.assetIds, estimateIds: [limits.estimateId] })
  if (problem) return { error: 'Use only the files the office gave this draft (by their ids). ' + problem }
  return pieces
}
