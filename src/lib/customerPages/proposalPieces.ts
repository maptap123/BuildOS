// A Proposal built from pieces (issue #19, docs/adr/0003-proposals-built-from-pieces.md).
// Stored as proposal_pages.pieces (jsonb array, in the order the Client reads them); null there
// means an old-style Proposal written as its own HTML page. Media pieces point at the Proposal's
// own files (proposal_page_assets, public `proposal-assets` bucket); the Estimate piece points at
// an Estimate on the Lead or its Job and is always shown the Client way (no line prices).
// Pure, so the builder, the API and Fixer (#21, drafting) all save pieces through cleanPieces.

export type PieceType = 'intro' | 'gallery' | 'video' | 'floor_plans' | 'estimate' | 'included' | 'notes'

export type Piece =
  | { id: string; type: 'intro'; title: string; text: string }
  | { id: string; type: 'gallery'; title: string; asset_ids: string[] }
  | { id: string; type: 'video'; title: string; asset_id: string | null }
  | { id: string; type: 'floor_plans'; title: string; asset_ids: string[] }
  | { id: string; type: 'estimate'; estimate_id: string | null }
  | { id: string; type: 'included'; included: string[]; not_included: string[] }
  | { id: string; type: 'notes'; title: string; text: string }

export const PIECE_TYPES: PieceType[] = ['intro', 'gallery', 'video', 'floor_plans', 'estimate', 'included', 'notes']

/** The office's words for each piece. */
export const PIECE_LABEL: Record<PieceType, string> = {
  intro: 'Title and intro',
  gallery: 'Photos and renders',
  video: 'Video',
  floor_plans: 'Floor plans',
  estimate: 'Estimate · no line prices',
  included: 'Included / not included',
  notes: 'Notes',
}

export const MAX_PIECES = 40
const TEXT_MAX = 8000
const TITLE_MAX = 200

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 60) : [])
const lines = (v: unknown) => (Array.isArray(v) ? v.flatMap(x => (typeof x === 'string' && x.trim() ? [x.trim().slice(0, 300)] : [])).slice(0, 60) : [])
const idOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null)

export function newPieceId(): string {
  return `pc_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

/** An empty piece of one kind, ready to fill in. */
export function newPiece(type: PieceType, id: string = newPieceId()): Piece {
  switch (type) {
    case 'intro': return { id, type, title: '', text: '' }
    case 'gallery': return { id, type, title: '', asset_ids: [] }
    case 'video': return { id, type, title: '', asset_id: null }
    case 'floor_plans': return { id, type, title: '', asset_ids: [] }
    case 'estimate': return { id, type, estimate_id: null }
    case 'included': return { id, type, included: [], not_included: [] }
    case 'notes': return { id, type, title: '', text: '' }
  }
}

/**
 * The pieces as they may be saved: known kinds only, each with only its own fields, every id
 * unique, at most one Estimate. Null when the input isn't a list. Throws on a second Estimate.
 */
export function cleanPieces(input: unknown): Piece[] | null {
  if (!Array.isArray(input)) return null
  const seen = new Set<string>()
  const out: Piece[] = []
  for (const raw of input.slice(0, MAX_PIECES)) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    if (!PIECE_TYPES.includes(r.type as PieceType)) continue
    let id = typeof r.id === 'string' && r.id ? r.id.slice(0, 64) : newPieceId()
    while (seen.has(id)) id = newPieceId()
    seen.add(id)
    const type = r.type as PieceType
    switch (type) {
      case 'intro':
      case 'notes':
        out.push({ id, type, title: str(r.title, TITLE_MAX), text: str(r.text, TEXT_MAX) }); break
      case 'gallery':
      case 'floor_plans':
        out.push({ id, type, title: str(r.title, TITLE_MAX), asset_ids: ids(r.asset_ids) }); break
      case 'video':
        out.push({ id, type, title: str(r.title, TITLE_MAX), asset_id: idOrNull(r.asset_id) }); break
      case 'estimate':
        out.push({ id, type, estimate_id: idOrNull(r.estimate_id) }); break
      case 'included':
        out.push({ id, type, included: lines(r.included), not_included: lines(r.not_included) }); break
    }
  }
  if (out.filter(p => p.type === 'estimate').length > 1) {
    throw new Error('A Proposal can have only one Estimate: it decides which Estimate the Contract comes from.')
  }
  return out
}

/** The Estimate a Proposal shows, which is the one its Contract comes from when it's chosen. */
export function estimateOfPieces(pieces: readonly Piece[]): string | null {
  for (const p of pieces) if (p.type === 'estimate') return p.estimate_id
  return null
}

/** Every Proposal file a piece points at. */
export function assetsOfPieces(pieces: readonly Piece[]): string[] {
  return pieces.flatMap(p => (p.type === 'gallery' || p.type === 'floor_plans' ? p.asset_ids : p.type === 'video' && p.asset_id ? [p.asset_id] : []))
}

/**
 * Why these pieces can't be saved on this Proposal, or null: every file must be one of this
 * Proposal's own, and the Estimate one on this Lead or its Job.
 */
export function piecesProblem(pieces: readonly Piece[], known: { assetIds: readonly string[]; estimateIds: readonly string[] }): string | null {
  const assets = new Set(known.assetIds)
  if (assetsOfPieces(pieces).some(id => !assets.has(id))) return 'A piece points at a file that isn’t one of this Proposal’s files. Upload it to the Proposal first.'
  const est = estimateOfPieces(pieces)
  if (est && !known.estimateIds.includes(est)) return 'That Estimate isn’t on this Lead or its Job.'
  return null
}

/** Moves one piece to `toIndex`, keeping the others in order. */
export function movePiece<T extends { id: string }>(pieces: readonly T[], id: string, toIndex: number): T[] {
  const moved = pieces.find(p => p.id === id)
  if (!moved) return [...pieces]
  const rest = pieces.filter(p => p.id !== id)
  rest.splice(Math.max(0, Math.min(toIndex, rest.length)), 0, moved)
  return rest
}
