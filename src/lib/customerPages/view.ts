// What the Homeowner may see on their Customer Page. Pure: the office's choices go in,
// the page comes out. Nothing here changes what is shown; only office actions do.
// The one derived thing is the "Needs your attention" notice.

import { priceEstimate } from '@/lib/estimates/totals'
import { comparePhases } from '@/lib/estimates/divisions'

export type ItemKind = 'proposal' | 'contract' | 'update' | 'change_order' | 'estimate' | 'photo' | 'file'

export interface PageItem {
  id: string
  kind: ItemKind
  shown: boolean
  sort_order: number
  /** The Proposal Page, Contract, Update, Change Order or Estimate this item puts on the page. */
  ref_id: string
}

export interface ProposalRef { id: string; name: string; public_token: string }
export interface ContractRef {
  id: string
  status: 'draft' | 'signed'
  /** A draft is ready when nothing is missing and it can be signed. */
  ready: boolean
}
/**
 * A Change Order as the Homeowner may see it. `awaiting` is offered for signing; `signed` and
 * `approved` (approved by the office on paper) are done; `declined` the Homeowner said no to.
 * Drafts and voided ones are never offered, even when shown.
 */
export interface ChangeOrderRef {
  id: string
  co_number: string
  title: string
  status: 'awaiting' | 'signed' | 'approved' | 'declined' | 'not_offered'
}
/** An Estimate line as it comes from the database. Prices go in; they never come out. */
export interface EstimateLineRef {
  description: string
  notes: string | null
  phase: string | null
  cost_code: string | null
  uom: string | null
  quantity: number | string | null
  unit_cost: number | string | null
  markup_pct: number | string | null
  labor_cost?: number | string | null
  material_cost?: number | string | null
  sub_cost?: number | string | null
  sort_order: number
  client_visible: boolean | null
}
export interface EstimateRef {
  id: string
  title: string
  /** The Estimate's own display settings. Read by the printout only: the Customer Page ignores them. */
  proposal_display?: unknown
  lines: EstimateLineRef[]
}

/**
 * An Estimate as the Client sees it on the Customer Page: always each line's cost code,
 * description, quantity and unit under its Phase, and one total. Never a line or Phase price,
 * whatever the Estimate's display settings say (the printed Estimate keeps its own settings).
 */
export interface EstimateView {
  id: string
  title: string
  phases: { name: string; lines: { cost_code: string | null; description: string; notes: string | null; quantity: number; unit: string }[] }[]
  total: number
}

export interface UpdateRef { id: string; body: string; posted_at: string; photo_ids: string[] }

/**
 * A photo (picked from Daily Logs or uploaded) or a file from the Job's folder (floor plan, PDF,
 * spec sheet) that the office put on the page. Served only through the page's link, and only
 * while it is shown (issue #18).
 */
export interface MediaRef { id: string; kind: 'photo' | 'file'; name: string; mime: string | null; caption: string | null }

export interface CustomerPageData {
  items: PageItem[]
  proposals: Record<string, ProposalRef>
  contracts: Record<string, ContractRef>
  updates: Record<string, UpdateRef>
  change_orders: Record<string, ChangeOrderRef>
  estimates?: Record<string, EstimateRef>
  media?: Record<string, MediaRef>
  chosen_proposal_page_id: string | null
}

export interface AttentionItem { kind: 'sign_contract' | 'sign_change_order'; text: string; ref_id?: string }

export interface CustomerView {
  attention: AttentionItem[]
  proposals: (ProposalRef & { chosen: boolean })[]
  contract: ContractRef | null
  updates: UpdateRef[]
  changeOrders: ChangeOrderRef[]
  estimates: EstimateView[]
  /** The Proposal tab, in the office's order (drag to reorder): Proposals and Estimates together. */
  proposalTab: ({ kind: 'proposal'; proposal: ProposalRef & { chosen: boolean } } | { kind: 'estimate'; estimate: EstimateView })[]
  photos: MediaRef[]
  files: MediaRef[]
  /** The Documents tab, in the office's order: the Contract, Change Orders, photos and files together. */
  documents: (
    | { kind: 'contract'; contract: ContractRef }
    | { kind: 'change_order'; changeOrder: ChangeOrderRef }
    | { kind: 'photo'; photo: MediaRef }
    | { kind: 'file'; file: MediaRef }
  )[]
  allowsPhoto: (photoId: string) => boolean
  /** A page photo or file may be served: only while the office shows it. */
  allowsMedia: (mediaId: string) => boolean
}

export function customerView(data: CustomerPageData): CustomerView {
  const shown = data.items.filter(i => i.shown).sort((a, b) => a.sort_order - b.sort_order)

  const proposals = shown
    .filter(i => i.kind === 'proposal' && data.proposals[i.ref_id])
    .map(i => ({ ...data.proposals[i.ref_id], chosen: i.ref_id === data.chosen_proposal_page_id }))

  // A draft that isn't ready yet stays off the page even when shown: never a half-made Contract.
  const contract = shown
    .filter(i => i.kind === 'contract')
    .map(i => data.contracts[i.ref_id])
    .find(c => c && (c.status === 'signed' || c.ready)) ?? null

  const updates = shown
    .filter(i => i.kind === 'update' && data.updates[i.ref_id])
    .map(i => data.updates[i.ref_id])
    .sort((a, b) => b.posted_at.localeCompare(a.posted_at))

  const changeOrders = shown
    .filter(i => i.kind === 'change_order')
    .map(i => data.change_orders[i.ref_id])
    .filter((c): c is ChangeOrderRef => Boolean(c) && c.status !== 'not_offered')

  const estimates = shown
    .filter(i => i.kind === 'estimate' && data.estimates?.[i.ref_id])
    .map(i => estimateView(data.estimates![i.ref_id]))

  const media = (kind: MediaRef['kind']) => shown
    .filter(i => i.kind === kind && data.media?.[i.ref_id]?.kind === kind)
    .map(i => data.media![i.ref_id])
  const photos = media('photo')
  const files = media('file')

  // The tabs keep the office's order across kinds; the lists above already keep it within one kind.
  const proposalTab: CustomerView['proposalTab'] = shown.flatMap((i): CustomerView['proposalTab'] => {
    if (i.kind === 'proposal') { const p = proposals.find(x => x.id === i.ref_id); return p ? [{ kind: 'proposal', proposal: p }] : [] }
    if (i.kind === 'estimate') { const e = estimates.find(x => x.id === i.ref_id); return e ? [{ kind: 'estimate', estimate: e }] : [] }
    return []
  })
  const documents: CustomerView['documents'] = shown.flatMap((i): CustomerView['documents'] => {
    if (i.kind === 'contract') return contract && contract.id === i.ref_id ? [{ kind: 'contract', contract }] : []
    if (i.kind === 'change_order') { const co = changeOrders.find(x => x.id === i.ref_id); return co ? [{ kind: 'change_order', changeOrder: co }] : [] }
    if (i.kind === 'photo') { const ph = photos.find(x => x.id === i.ref_id); return ph ? [{ kind: 'photo', photo: ph }] : [] }
    if (i.kind === 'file') { const f = files.find(x => x.id === i.ref_id); return f ? [{ kind: 'file', file: f }] : [] }
    return []
  })

  const attention: AttentionItem[] = []
  if (contract && contract.status === 'draft') attention.push({ kind: 'sign_contract', text: 'Sign your contract' })
  for (const co of changeOrders) {
    if (co.status === 'awaiting') {
      attention.push({ kind: 'sign_change_order', text: `Sign change order ${co.co_number}: ${co.title}`, ref_id: co.id })
    }
  }

  const updatePhotos = new Set(updates.flatMap(u => u.photo_ids))
  const shownMedia = new Set([...photos, ...files].map(m => m.id))
  return {
    attention, proposals, contract, updates, changeOrders, estimates, photos, files, proposalTab, documents,
    allowsPhoto: id => updatePhotos.has(id),
    allowsMedia: id => shownMedia.has(id),
  }
}

/** The Customer Page's one way to show an Estimate. Builds the output field by field so no price can leak through. */
export function estimateView(e: EstimateRef): EstimateView {
  const visible = e.lines.filter(l => l.client_visible !== false).sort((a, b) => a.sort_order - b.sort_order)
  const byPhase = new Map<string, EstimateView['phases'][number]['lines']>()
  for (const l of visible) {
    const name = l.phase || 'Project'
    byPhase.set(name, [...(byPhase.get(name) ?? []), {
      cost_code: l.cost_code ?? null,
      description: l.description,
      notes: l.notes ?? null,
      quantity: Number(l.quantity ?? 0),
      unit: l.uom ?? '',
    }])
  }
  const phases = [...byPhase.entries()].sort((a, b) => comparePhases(a[0], b[0])).map(([name, lines]) => ({ name, lines }))
  const total = Math.round(priceEstimate(visible).price * 100) / 100
  return { id: e.id, title: e.title, phases, total }
}
