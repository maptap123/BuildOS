// What the Homeowner may see on their Customer Page. Pure: the office's choices go in,
// the page comes out. Nothing here changes what is shown; only office actions do.
// The one derived thing is the "Needs your attention" notice.

import { priceEstimate } from '@/lib/estimates/totals'
import { comparePhases } from '@/lib/estimates/divisions'
import type { Piece } from './proposalPieces'

export type ItemKind = 'proposal' | 'contract' | 'update' | 'change_order' | 'estimate' | 'photo' | 'file'

/** The Client's tabs besides Home. The office can turn any of them off by hand. */
export type PageTab = 'proposal' | 'estimate' | 'documents' | 'updates'
export const PAGE_TABS: readonly PageTab[] = ['proposal', 'estimate', 'documents', 'updates']

/** The tab an item is on, for the Client and in the builder. */
export const TAB_OF_KIND: Record<ItemKind, PageTab> = {
  proposal: 'proposal',
  estimate: 'estimate',
  contract: 'documents',
  change_order: 'documents',
  photo: 'documents',
  file: 'documents',
  update: 'updates',
}

export interface PageItem {
  id: string
  kind: ItemKind
  shown: boolean
  sort_order: number
  /** The Proposal Page, Contract, Update, Change Order or Estimate this item puts on the page. */
  ref_id: string
}

/**
 * A Proposal. `pieces` is set when it was built from pieces in the builder (issue #19); without
 * it, it is an old-style Proposal written as its own page (/p/<token>) and shown as that page.
 */
export interface ProposalRef { id: string; name: string; public_token: string; pieces?: Piece[] | null }
/** A file of a Proposal (photo, render, video, floor plan) in the public proposal-assets bucket. */
export interface ProposalAssetRef { id: string; page_id: string; url: string | null; mime_type: string | null; caption: string | null; file_name: string }

/** A piece as the Client sees it: files resolved to links, the Estimate in the Client layout. */
export type PieceView =
  | { type: 'intro'; title: string; text: string }
  /** `files`: anything in the gallery that isn't a picture (a PDF of renderings), shown as a link. */
  | { type: 'gallery'; title: string; photos: { url: string; caption: string | null }[]; files: { url: string; caption: string | null; name: string }[] }
  | { type: 'video'; title: string; url: string; caption: string | null }
  | { type: 'floor_plans'; title: string; files: { url: string; caption: string | null; name: string; image: boolean }[] }
  | { type: 'estimate'; estimate: EstimateView }
  | { type: 'included'; included: string[]; not_included: string[] }
  | { type: 'notes'; title: string; text: string }
export type ProposalView = Omit<ProposalRef, 'pieces'> & { chosen: boolean; pieces: PieceView[] | null }
export interface ContractRef {
  id: string
  status: 'draft' | 'signed'
  /** A draft is ready when nothing is missing and it can be signed. */
  ready: boolean
  /** The Estimate it was made from: the Client sees it on the Estimate tab. */
  estimate_id?: string | null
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
  /** A voided Estimate never shows on the Client page. */
  status?: string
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
  /** The files of the Lead's Proposals, by id. */
  proposal_assets?: Record<string, ProposalAssetRef>
  media?: Record<string, MediaRef>
  chosen_proposal_page_id: string | null
  /** Tabs the office turned off: they and everything on them are out of the Client's sight. */
  hidden_tabs?: readonly string[]
  /** The photo the office picked for Home (one of the page's photos); null = automatic. */
  home_media_id?: string | null
}

export interface AttentionItem { kind: 'sign_contract' | 'sign_change_order'; text: string; ref_id?: string }

export interface CustomerView {
  /** Tabs the office turned off. */
  hiddenTabs: PageTab[]
  /** The Home photo the office picked, if any: served even when it isn't shown on Documents. */
  homePhoto: MediaRef | null
  attention: AttentionItem[]
  proposals: ProposalView[]
  contract: ContractRef | null
  updates: UpdateRef[]
  changeOrders: ChangeOrderRef[]
  estimates: EstimateView[]
  /**
   * The Estimate tab: the Estimates the office shows, in its order, then the Contract's Estimate
   * when the Contract is on the page (always the Client way: no line prices, one total).
   */
  estimateTab: { estimate: EstimateView; forContract: boolean }[]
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
  const hiddenTabs = PAGE_TABS.filter(t => data.hidden_tabs?.includes(t))
  // An item on a tab the office turned off is as good as hidden: nothing on it reaches the Client.
  const shown = data.items.filter(i => i.shown && !hiddenTabs.includes(TAB_OF_KIND[i.kind]))
    .sort((a, b) => a.sort_order - b.sort_order)

  const proposals = shown
    .filter(i => i.kind === 'proposal' && data.proposals[i.ref_id])
    .map((i): ProposalView => {
      const { pieces, ...p } = data.proposals[i.ref_id]
      return { ...p, chosen: i.ref_id === data.chosen_proposal_page_id, pieces: pieces ? piecesView(pieces, p.id, data) : null }
    })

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
    .filter(i => i.kind === 'estimate' && clientEstimate(data, i.ref_id))
    .map(i => estimateView(clientEstimate(data, i.ref_id)!))

  const media = (kind: MediaRef['kind']) => shown
    .filter(i => i.kind === kind && data.media?.[i.ref_id]?.kind === kind)
    .map(i => data.media![i.ref_id])
  const photos = media('photo')
  const files = media('file')

  const contractEstimate = contract?.estimate_id && !estimates.some(e => e.id === contract.estimate_id)
    ? clientEstimate(data, contract.estimate_id) : undefined
  const estimateTab: CustomerView['estimateTab'] = hiddenTabs.includes('estimate') ? [] : [
    ...estimates.map(estimate => ({ estimate, forContract: estimate.id === contract?.estimate_id })),
    ...(contractEstimate ? [{ estimate: estimateView(contractEstimate), forContract: true }] : []),
  ]

  // The Documents tab keeps the office's order across kinds; the lists above keep it within one kind.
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
  const picked = data.home_media_id ? data.media?.[data.home_media_id] : undefined
  const homePhoto = picked?.kind === 'photo' ? picked : null
  const shownMedia = new Set([...photos, ...files, ...(homePhoto ? [homePhoto] : [])].map(m => m.id))
  return {
    hiddenTabs, homePhoto, attention, proposals, contract, updates, changeOrders, estimates, photos, files, estimateTab, documents,
    allowsPhoto: id => updatePhotos.has(id),
    allowsMedia: id => shownMedia.has(id),
  }
}

/** An Estimate on this Lead or Job the Client may see: never a voided one. */
function clientEstimate(data: CustomerPageData, id: string): EstimateRef | undefined {
  const e = data.estimates?.[id]
  return e && e.status !== 'voided' ? e : undefined
}

/**
 * A piece-built Proposal as the Client sees it. Files must be this Proposal's own; the Estimate
 * must be one on this Lead or Job and always shows the Client way. Empty pieces are left out.
 */
function piecesView(pieces: Piece[], proposalId: string, data: CustomerPageData): PieceView[] {
  const file = (id: string) => {
    const a = data.proposal_assets?.[id]
    return a && a.page_id === proposalId && a.url ? { ...a, url: a.url } : null
  }
  const files = (ids: string[]) => ids.flatMap(id => { const f = file(id); return f ? [f] : [] })
  return pieces.flatMap((p): PieceView[] => {
    switch (p.type) {
      case 'intro':
      case 'notes':
        // Notes need words; an intro can be a title by itself.
        return p.text.trim() || (p.type === 'intro' && p.title.trim()) ? [{ type: p.type, title: p.title.trim(), text: p.text.trim() }] : []
      case 'gallery': {
        const all = files(p.asset_ids)
        const photos = all.filter(f => isImage(f.mime_type, f.file_name)).map(f => ({ url: f.url, caption: f.caption }))
        const others = all.filter(f => !isImage(f.mime_type, f.file_name)).map(f => ({ url: f.url, caption: f.caption, name: f.file_name }))
        return photos.length || others.length ? [{ type: 'gallery', title: p.title.trim(), photos, files: others }] : []
      }
      case 'video': {
        const f = p.asset_id ? file(p.asset_id) : null
        return f ? [{ type: 'video', title: p.title.trim(), url: f.url, caption: f.caption }] : []
      }
      case 'floor_plans': {
        const fs = files(p.asset_ids).map(f => ({ url: f.url, caption: f.caption, name: f.file_name, image: isImage(f.mime_type, f.file_name) }))
        return fs.length ? [{ type: 'floor_plans', title: p.title.trim(), files: fs }] : []
      }
      case 'estimate': {
        const e = p.estimate_id ? clientEstimate(data, p.estimate_id) : undefined
        return e ? [{ type: 'estimate', estimate: estimateView(e) }] : []
      }
      case 'included':
        return p.included.length || p.not_included.length ? [{ type: 'included', included: p.included, not_included: p.not_included }] : []
    }
  })
}

/** A photo or render, by its type or else its name. */
export const isImage = (mime: string | null, name: string) =>
  mime ? mime.startsWith('image/') : /\.(jpe?g|png|gif|webp|avif|heic)$/i.test(name)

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
