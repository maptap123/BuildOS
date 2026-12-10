import { randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { absoluteUrl } from '@/lib/appUrl'
import { draftProblem, estimateTitle, loadEstimate, type ContractRow } from '@/lib/contracts/server'
import { customerEmailEnabled } from '@/lib/email/customerMail'
import { CHANGE_ORDER_SELECT, customerStatus, type ChangeOrderRow } from '@/lib/changeOrders/server'
import { PAGE_TABS, type CustomerPageData, type EstimateRef, type ItemKind, type PageItem, type PageTab, type ProposalAssetRef } from './view'
import { sortOrderChanges } from './builderRail'
import { cleanPieces, estimateOfPieces, newPiece, piecesProblem, type Piece } from './proposalPieces'
import {
  deleteMedia, loadMedia, LOG_PHOTO_BUCKET, MEDIA_BUCKET, mediaRef, parseMediaAction, savePhoto, saveFolderFile,
  type MediaAction, type MediaRow,
} from './media'

// The Customer Page: one private link per Lead and the Job it becomes (GLOSSARY.md).
// Office actions here are the only thing that changes what the Homeowner sees.

type Admin = SupabaseClient

export interface CustomerPageRow {
  id: string
  lead_id: string | null
  job_id: string | null
  public_token: string
  link_enabled: boolean
  chosen_proposal_page_id: string | null
  /** Tabs the office turned off (view.ts PageTab). */
  hidden_tabs?: string[] | null
  /** The photo the office picked for the Home screen; null = automatic. */
  home_media_id?: string | null
  view_count: number
  last_viewed_at: string | null
}

export { MEDIA_BUCKET }

export const customerPageUrl = (token: string) => absoluteUrl(`/c/${token}`) || `/c/${token}`

async function jobForLead(admin: Admin, leadId: string): Promise<string | null> {
  const { data: lead } = await admin.from('leads').select('converted_job_id').eq('id', leadId).maybeSingle()
  if (lead?.converted_job_id) return lead.converted_job_id
  const { data: job } = await admin.from('jobs').select('id').eq('lead_id', leadId).is('deleted_at', null).limit(1).maybeSingle()
  return job?.id ?? null
}

/** The Lead's Customer Page, made the first time the office opens it. Keeps its Job link current. */
export async function ensureCustomerPage(admin: Admin, leadId: string, userId: string | null): Promise<CustomerPageRow> {
  const { data: existing } = await admin.from('customer_pages').select('*').eq('lead_id', leadId).maybeSingle()
  const jobId = await jobForLead(admin, leadId)
  if (existing) {
    if (jobId && existing.job_id !== jobId) {
      await admin.from('customer_pages').update({ job_id: jobId }).eq('id', existing.id)
      existing.job_id = jobId
    }
    return existing as CustomerPageRow
  }
  const { data, error } = await admin.from('customer_pages')
    .upsert({ lead_id: leadId, job_id: jobId, created_by: userId }, { onConflict: 'lead_id', ignoreDuplicates: false })
    .select('*').single()
  if (error) throw new Error(error.message)
  return data as CustomerPageRow
}

export async function pageByToken(admin: Admin, token: string): Promise<CustomerPageRow | null> {
  if (!token || token.length < 20) return null
  const { data } = await admin.from('customer_pages').select('*').eq('public_token', token).maybeSingle()
  return (data as CustomerPageRow | null) ?? null
}

interface ItemRow {
  id: string
  kind: ItemKind
  shown: boolean
  sort_order: number
  proposal_page_id: string | null
  contract_id: string | null
  update_id: string | null
  change_order_id: string | null
  estimate_id: string | null
  media_id: string | null
}

export interface UpdatePhotoRow {
  id: string
  update_id: string
  source: 'upload' | 'log_photo'
  storage_path: string | null
  log_photo_id: string | null
  sort_order: number
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface LoadedPage {
  page: CustomerPageRow
  data: CustomerPageData
  items: ItemRow[]
  proposalPages: any[]
  /** The files of piece-built Proposals (public proposal-assets bucket only). */
  proposalAssets: ProposalAssetRef[]
  contracts: (ContractRow & { estimate: any; problem: string | null })[]
  updates: any[]
  photos: UpdatePhotoRow[]
  changeOrders: ChangeOrderRow[]
  estimates: EstimateRow[]
  /** Photos and files the office picked for the page (issue #18). */
  media: MediaRow[]
}

/** An Estimate on this Lead or its Job, with the lines the Client view needs. */
export interface EstimateRow extends Omit<EstimateRef, 'title'> {
  title: string | null
  job_name: string | null
  version: number
  status: string
}

const ESTIMATE_ITEM_SELECT = `id, title, job_name, version, status, proposal_display,
  lines:estimate_lines ( description, notes, phase, cost_code, uom, quantity, unit_cost, markup_pct, labor_cost, material_cost, sub_cost, sort_order, client_visible )`

const estimateLabel = (e: EstimateRow) => e.title || e.job_name || `Estimate v${e.version}`

const refOf = (i: ItemRow) => (i.proposal_page_id ?? i.contract_id ?? i.update_id ?? i.change_order_id ?? i.estimate_id ?? i.media_id)!

function estimatesFor(admin: Admin, page: CustomerPageRow) {
  const owners = [page.lead_id && `lead_id.eq.${page.lead_id}`, page.job_id && `job_id.eq.${page.job_id}`].filter(Boolean)
  if (!owners.length) return Promise.resolve({ data: [] as EstimateRow[] })
  return admin.from('estimates').select(ESTIMATE_ITEM_SELECT).or(owners.join(',')).order('created_at')
}

const PROPOSAL_MEDIA_BUCKET = 'proposal-assets'

/** The photos, renders, videos and plans uploaded to piece-built Proposals. Private-bucket files never count. */
async function loadProposalAssets(admin: Admin, pageIds: string[]): Promise<ProposalAssetRef[]> {
  if (!pageIds.length) return []
  const { data } = await admin.from('proposal_page_assets')
    .select('id, page_id, bucket, storage_path, file_name, mime_type, caption, sort_order')
    .in('page_id', pageIds).order('sort_order').order('created_at')
  return (data ?? []).filter(a => (a.bucket ?? PROPOSAL_MEDIA_BUCKET) === PROPOSAL_MEDIA_BUCKET).map(a => ({
    id: a.id, page_id: a.page_id, file_name: a.file_name, mime_type: a.mime_type, caption: a.caption,
    url: admin.storage.from(PROPOSAL_MEDIA_BUCKET).getPublicUrl(a.storage_path).data.publicUrl,
  }))
}

/** Everything on the page and behind it: what the customer view and the office panel both need. */
export async function loadCustomerPage(admin: Admin, page: CustomerPageRow): Promise<LoadedPage> {
  const [{ data: items }, { data: proposalPages }, { data: contractRows }, { data: updates }, { data: changeOrders }, { data: estimateRows }, media] = await Promise.all([
    admin.from('customer_page_items').select('id, kind, shown, sort_order, proposal_page_id, contract_id, update_id, change_order_id, estimate_id, media_id')
      .eq('customer_page_id', page.id).order('sort_order'),
    // Proposal pages belong to a Lead, so a Job-only page (no Lead) has none.
    page.lead_id
      ? admin.from('proposal_pages').select('id, name, status, public_token, estimate_id, html, pieces, view_count, last_viewed_at')
        .eq('lead_id', page.lead_id).order('sort_order').order('created_at')
      : Promise.resolve({ data: [] as any[] }),
    // A Lead's Contracts follow the Lead; a Job-only page has the Job's.
    page.lead_id
      ? admin.from('contracts').select('*').eq('lead_id', page.lead_id).order('created_at')
      : page.job_id
        ? admin.from('contracts').select('*').eq('job_id', page.job_id).order('created_at')
        : Promise.resolve({ data: [] as ContractRow[] }),
    admin.from('customer_page_updates').select('id, body, posted_at, updated_at, posted_by, poster:posted_by ( full_name )')
      .eq('customer_page_id', page.id).order('posted_at', { ascending: false }),
    // Change Orders belong to the Job, so a page has none until its Lead becomes a Job.
    page.job_id
      ? admin.from('change_orders').select(CHANGE_ORDER_SELECT).eq('job_id', page.job_id).order('co_number')
      : Promise.resolve({ data: [] as ChangeOrderRow[] }),
    // Estimates on the Lead, or on the Job it became.
    estimatesFor(admin, page),
    loadMedia(admin, page.id),
  ])
  const estimates = (estimateRows ?? []) as unknown as EstimateRow[]
  const cos = (changeOrders ?? []) as unknown as ChangeOrderRow[]
  const updateIds = (updates ?? []).map(u => u.id)
  const { data: photos } = updateIds.length
    ? await admin.from('customer_page_update_photos').select('id, update_id, source, storage_path, log_photo_id, sort_order')
      .in('update_id', updateIds).order('sort_order')
    : { data: [] as UpdatePhotoRow[] }

  const contracts = await Promise.all((contractRows ?? []).map(async (c: ContractRow) => {
    const estimate = await loadEstimate(admin, { id: c.estimate_id })
    const problem = c.status === 'signed' ? null : estimate ? draftProblem(estimate, c) : 'The estimate is missing.'
    return { ...c, estimate, problem }
  }))

  const pages = (proposalPages ?? []).map(({ html, pieces, ...p }) => {
    // Pieces as saved; anything malformed (or a second Estimate) shows nothing rather than failing the page.
    let clean: Piece[] | null = null
    try { clean = pieces == null ? null : cleanPieces(pieces) ?? [] } catch { clean = [] }
    return { ...p, has_html: Boolean(html), pieces: clean, built: Boolean(html) || clean !== null }
  })
  const proposalAssets = await loadProposalAssets(admin, pages.filter(p => p.pieces).map(p => p.id))
  const data: CustomerPageData = {
    items: (items ?? []).map(i => ({ id: i.id, kind: i.kind, shown: i.shown, sort_order: i.sort_order, ref_id: refOf(i as ItemRow) }) as PageItem),
    proposals: Object.fromEntries(pages.filter(p => p.built).map(p => [p.id, { id: p.id, name: p.name, public_token: p.public_token, pieces: p.pieces }])),
    proposal_assets: Object.fromEntries(proposalAssets.map(a => [a.id, a])),
    contracts: Object.fromEntries(contracts.map(c => [c.id, {
      id: c.id,
      status: c.status,
      ready: c.status === 'draft' && !c.problem && c.estimate?.status === 'sent',
      estimate_id: c.estimate_id ?? null,
    }])),
    updates: Object.fromEntries((updates ?? []).map(u => [u.id, {
      id: u.id,
      body: u.body,
      posted_at: u.posted_at,
      photo_ids: (photos ?? []).filter(p => p.update_id === u.id).map(p => p.id),
    }])),
    change_orders: Object.fromEntries(cos.map(c => [c.id, { id: c.id, co_number: c.co_number, title: c.title, status: customerStatus(c) }])),
    estimates: Object.fromEntries(estimates.map(e => [e.id, { ...e, title: estimateLabel(e) }])),
    media: Object.fromEntries(media.map(m => [m.id, mediaRef(m)])),
    chosen_proposal_page_id: page.chosen_proposal_page_id,
    hidden_tabs: page.hidden_tabs ?? [],
    home_media_id: page.home_media_id ?? null,
  }
  return {
    page, data, items: (items ?? []) as ItemRow[], proposalPages: pages, proposalAssets, contracts,
    updates: updates ?? [], photos: (photos ?? []) as UpdatePhotoRow[], changeOrders: cos, estimates, media,
  }
}

/** The bytes of one Update photo, wherever it is stored. */
export async function photoBytes(admin: Admin, photo: UpdatePhotoRow): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  let bucket = MEDIA_BUCKET
  let path = photo.storage_path
  if (photo.source === 'log_photo') {
    const { data } = await admin.from('log_photos').select('storage_path').eq('id', photo.log_photo_id!).maybeSingle()
    bucket = LOG_PHOTO_BUCKET
    path = data?.storage_path ?? null
  }
  if (!path) return null
  const { data } = await admin.storage.from(bucket).download(path)
  if (!data) return null
  return { bytes: await data.arrayBuffer(), type: data.type || 'image/jpeg' }
}

/** Counts a Homeowner's visit (never the office's). */
export async function recordView(admin: Admin, page: CustomerPageRow) {
  await admin.from('customer_pages')
    .update({ view_count: (page.view_count ?? 0) + 1, last_viewed_at: new Date().toISOString() })
    .eq('id', page.id)
}

// ─── Office actions ────────────────────────────────────────────────────────────

export type OfficeAction =
  | { action: 'show' | 'hide' | 'remove'; item_id: string }
  | { action: 'add_proposal'; proposal_page_id: string }
  | { action: 'add_contract'; contract_id: string }
  | { action: 'add_change_order'; change_order_id: string }
  | { action: 'add_estimate'; estimate_id: string }
  | { action: 'choose'; proposal_page_id: string | null }
  /** Turn one of the Client's tabs off (and everything on it out of sight) or back on. */
  | { action: 'set_tab'; tab: PageTab; visible: boolean }
  /** The Home screen's photo: one of the page's photos, or null for automatic. */
  | { action: 'set_home_photo'; media_id: string | null }
  | { action: 'add_update' | 'edit_update'; update_id?: string; body: string; photos: PhotoInput[]; hidden?: boolean }
  | { action: 'link_disable' | 'link_enable' | 'link_replace' }
  /** Drag to reorder: every item on the page, in its new order (issue #16). */
  | { action: 'reorder'; item_ids: string[] }
  /** A new Proposal built from pieces (issue #19), added to the page hidden. */
  | { action: 'new_proposal'; name: string; pieces?: Piece[] }
  /** Saves a piece-built Proposal's name and pieces (add, edit, reorder, remove pieces). */
  | { action: 'save_proposal'; proposal_page_id: string; name?: string; pieces: Piece[] }
  /** A photo or a file from the Job's folder (issue #18). */
  | MediaAction

export type PhotoInput = { source: 'upload'; storage_path: string } | { source: 'log_photo'; log_photo_id: string }

export interface EmailDraft { to: string; subject: string; body: string }

export class ActionError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

/** Contract, Change Order and Estimate items need the estimate permission (budget); everything else needs leads. */
export function actionNeedsContractPerm(loaded: LoadedPage, a: OfficeAction): boolean {
  if (a.action === 'add_contract' || a.action === 'add_change_order' || a.action === 'add_estimate') return true
  // Putting an Estimate in a Proposal (or changing which) is putting an Estimate on the page.
  if (a.action === 'new_proposal' || a.action === 'save_proposal') {
    const was = a.action === 'save_proposal' ? loaded.proposalPages.find(p => p.id === a.proposal_page_id)?.estimate_id ?? null : null
    const now = estimateOfPieces(a.pieces ?? [])
    return now !== null && now !== was
  }
  if ('item_id' in a) {
    const kind = loaded.items.find(i => i.id === a.item_id)?.kind
    return kind === 'contract' || kind === 'change_order' || kind === 'estimate'
  }
  return false
}

/** The Estimates a Proposal may hold: on this Lead or Job, and not voided. */
const usableEstimateIds = (loaded: LoadedPage) => loaded.estimates.filter(e => e.status !== 'voided').map(e => e.id)

async function nextSort(admin: Admin, pageId: string) {
  const { data } = await admin.from('customer_page_items').select('sort_order').eq('customer_page_id', pageId)
    .order('sort_order', { ascending: false }).limit(1).maybeSingle()
  return (data?.sort_order ?? -1) + 1
}

function cleanPhotos(input: unknown): PhotoInput[] {
  if (!Array.isArray(input)) return []
  return input.slice(0, 30).flatMap((p: any): PhotoInput[] => {
    if (p?.source === 'upload' && typeof p.storage_path === 'string') return [{ source: 'upload', storage_path: p.storage_path }]
    if (p?.source === 'log_photo' && typeof p.log_photo_id === 'string') return [{ source: 'log_photo', log_photo_id: p.log_photo_id }]
    return []
  })
}

export function parseAction(body: any): OfficeAction | null {
  const media = parseMediaAction(body)
  if (media !== undefined) return media
  const a = body?.action
  if (a === 'show' || a === 'hide' || a === 'remove') return typeof body.item_id === 'string' ? { action: a, item_id: body.item_id } : null
  if (a === 'add_proposal') return typeof body.proposal_page_id === 'string' ? { action: a, proposal_page_id: body.proposal_page_id } : null
  if (a === 'add_contract') return typeof body.contract_id === 'string' ? { action: a, contract_id: body.contract_id } : null
  if (a === 'add_change_order') return typeof body.change_order_id === 'string' ? { action: a, change_order_id: body.change_order_id } : null
  if (a === 'add_estimate') return typeof body.estimate_id === 'string' ? { action: a, estimate_id: body.estimate_id } : null
  if (a === 'choose') return { action: a, proposal_page_id: typeof body.proposal_page_id === 'string' ? body.proposal_page_id : null }
  if (a === 'set_home_photo') {
    return body.media_id === null || typeof body.media_id === 'string' ? { action: a, media_id: body.media_id || null } : null
  }
  if (a === 'set_tab') {
    return PAGE_TABS.includes(body.tab) && typeof body.visible === 'boolean' ? { action: a, tab: body.tab, visible: body.visible } : null
  }
  if (a === 'add_update' || a === 'edit_update') {
    return {
      action: a,
      update_id: typeof body.update_id === 'string' ? body.update_id : undefined,
      body: typeof body.body === 'string' ? body.body.trim().slice(0, 5000) : '',
      photos: cleanPhotos(body.photos),
    }
  }
  if (a === 'link_disable' || a === 'link_enable' || a === 'link_replace') return { action: a }
  if (a === 'new_proposal' || a === 'save_proposal') {
    let pieces: Piece[] | null = null
    if (body.pieces !== undefined) {
      try { pieces = cleanPieces(body.pieces) } catch (e) {
        throw new ActionError(e instanceof Error ? e.message : 'Those pieces can’t be saved.')
      }
    }
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : ''
    if (a === 'new_proposal') return { action: a, name, ...(pieces ? { pieces } : {}) }
    if (typeof body.proposal_page_id !== 'string' || !pieces) return null
    return { action: a, proposal_page_id: body.proposal_page_id, pieces, ...(name ? { name } : {}) }
  }
  if (a === 'reorder') {
    return Array.isArray(body.item_ids) && body.item_ids.every((x: unknown) => typeof x === 'string')
      ? { action: a, item_ids: body.item_ids }
      : null
  }
  return null
}

async function savePhotos(admin: Admin, page: CustomerPageRow, updateId: string, photos: PhotoInput[]) {
  const logIds = photos.flatMap(p => (p.source === 'log_photo' ? [p.log_photo_id] : []))
  if (logIds.length) {
    if (!page.job_id) throw new ActionError('Daily Log photos can be picked once this lead has a job.')
    const { data } = await admin.from('log_photos').select('id').in('id', logIds).eq('job_id', page.job_id)
    if ((data ?? []).length !== new Set(logIds).size) throw new ActionError('Some of those photos are not from this job’s Daily Logs.')
  }
  if (photos.some(p => p.source === 'upload' && !p.storage_path.startsWith(`${page.id}/`))) {
    throw new ActionError('That photo upload doesn’t belong to this Customer Page.')
  }
  // New rows first, then drop the old ones, so a failed save never leaves an Update without photos.
  const { data: old } = await admin.from('customer_page_update_photos').select('id').eq('update_id', updateId)
  if (photos.length) await insertPhotos(admin, updateId, photos)
  if (old?.length) await admin.from('customer_page_update_photos').delete().in('id', old.map(o => o.id))
}

async function insertPhotos(admin: Admin, updateId: string, photos: PhotoInput[]) {
  const { error } = await admin.from('customer_page_update_photos').insert(photos.map((p, i) => ({
    update_id: updateId,
    source: p.source,
    storage_path: p.source === 'upload' ? p.storage_path : null,
    log_photo_id: p.source === 'log_photo' ? p.log_photo_id : null,
    sort_order: i,
  })))
  if (error) throw new ActionError(error.message, 500)
}

/** Applies one office action and returns a ready-made "Email the customer?" draft (or null). */
export async function applyAction(admin: Admin, loaded: LoadedPage, userId: string, a: OfficeAction): Promise<EmailDraft | null> {
  const { page } = loaded
  const item = 'item_id' in a ? loaded.items.find(i => i.id === a.item_id) : undefined
  if ('item_id' in a && !item) throw new ActionError('That item is no longer on this page.', 404)
  const draft = (event: DraftEvent) => emailDraft(admin, page, event)

  switch (a.action) {
    case 'show': {
      if (item!.kind === 'proposal') {
        const pp = loaded.proposalPages.find(p => p.id === item!.proposal_page_id)
        if (!pp?.built) throw new ActionError('This proposal page hasn’t been built yet.')
        if (pp.status !== 'published') await admin.from('proposal_pages').update({ status: 'published' }).eq('id', pp.id)
      }
      if (item!.kind === 'contract') {
        const c = loaded.contracts.find(x => x.id === item!.contract_id)
        if (!c) throw new ActionError('That contract no longer exists.', 404)
        if (c.problem) throw new ActionError(`The contract isn’t ready: ${c.problem}`)
        // Showing the Contract is what offers it for signing (it replaced "Mark as sent").
        if (c.status === 'draft' && c.estimate?.status === 'draft') {
          await admin.from('estimates').update({ status: 'sent' }).eq('id', c.estimate_id)
        } else if (c.status === 'draft' && c.estimate?.status !== 'sent') {
          throw new ActionError(`The estimate for this contract is ${c.estimate?.status ?? 'missing'}, so it can’t be signed.`)
        }
      }
      if (item!.kind === 'change_order') {
        const co = loaded.changeOrders.find(x => x.id === item!.change_order_id)
        if (!co) throw new ActionError('That change order no longer exists.', 404)
        if (co.status === 'voided' || co.status === 'rejected') throw new ActionError(`This change order is ${co.status}, so it can’t be shown.`)
        // Showing a Change Order is what offers it for signing, as with the Contract.
        if (co.status === 'draft' || (co.status === 'submitted' && co.client_rejected_at)) {
          await admin.from('change_orders').update({
            status: 'submitted', client_rejected_at: null,
            submitted_date: new Date().toISOString().slice(0, 10),
          }).eq('id', co.id).is('signed_at', null)
        }
      }
      if (item!.kind === 'estimate') {
        const e = loaded.estimates.find(x => x.id === item!.estimate_id)
        if (!e) throw new ActionError('That estimate no longer exists.', 404)
        if (e.status === 'voided') throw new ActionError('This estimate is voided, so it can’t be shown.')
      }
      await admin.from('customer_page_items').update({ shown: true, updated_at: new Date().toISOString() }).eq('id', item!.id)
      return draft(itemEvent(loaded, item!))
    }
    case 'hide':
      // A hidden Change Order keeps its status: hidden on the page means it can't be signed anywhere
      // (changeOrderAccess), and staying "submitted" keeps allowance-overage reconciling off it.
      if (item!.kind !== 'change_order') await withdrawContract(admin, loaded, item!)
      await admin.from('customer_page_items').update({ shown: false, updated_at: new Date().toISOString() }).eq('id', item!.id)
      return draft({ kind: 'changed' })
    case 'remove':
      await withdrawContract(admin, loaded, item!)
      await admin.from('customer_page_items').delete().eq('id', item!.id)
      if (item!.kind === 'update') await admin.from('customer_page_updates').delete().eq('id', item!.update_id!)
      if (item!.kind === 'photo' || item!.kind === 'file') {
        const m = loaded.media.find(x => x.id === item!.media_id)
        if (m) await deleteMedia(admin, m)
      }
      if (item!.kind === 'proposal' && page.chosen_proposal_page_id === item!.proposal_page_id) {
        await admin.from('customer_pages').update({ chosen_proposal_page_id: null }).eq('id', page.id)
      }
      return draft({ kind: 'changed' })
    case 'add_proposal': {
      const pp = loaded.proposalPages.find(p => p.id === a.proposal_page_id)
      if (!pp) throw new ActionError('That proposal page is not on this lead.', 404)
      if (loaded.items.some(i => i.proposal_page_id === pp.id)) throw new ActionError('That proposal is already on the page.', 409)
      // Added hidden: the office shows it when it's ready.
      await insertItem(admin, page.id, { kind: 'proposal', proposal_page_id: pp.id, shown: false })
      return null
    }
    case 'add_contract': {
      const c = loaded.contracts.find(x => x.id === a.contract_id)
      if (!c) throw new ActionError('That contract is not on this lead.', 404)
      if (loaded.items.some(i => i.contract_id === c.id)) throw new ActionError('That contract is already on the page.', 409)
      await insertItem(admin, page.id, { kind: 'contract', contract_id: c.id, shown: false })
      return null
    }
    case 'add_change_order': {
      const co = loaded.changeOrders.find(x => x.id === a.change_order_id)
      if (!co) throw new ActionError('That change order is not on this job.', 404)
      if (loaded.items.some(i => i.change_order_id === co.id)) throw new ActionError('That change order is already on the page.', 409)
      await insertItem(admin, page.id, { kind: 'change_order', change_order_id: co.id, shown: false })
      return null
    }
    case 'add_estimate': {
      const e = loaded.estimates.find(x => x.id === a.estimate_id)
      if (!e) throw new ActionError('That estimate is not on this lead or job.', 404)
      if (loaded.items.some(i => i.estimate_id === e.id)) throw new ActionError('That estimate is already on the page.', 409)
      await insertItem(admin, page.id, { kind: 'estimate', estimate_id: e.id, shown: false })
      return null
    }
    case 'set_home_photo': {
      if (a.media_id && !loaded.media.some(m => m.id === a.media_id && m.kind === 'photo')) {
        throw new ActionError('Pick a photo that is on this page.', 404)
      }
      const { error } = await admin.from('customer_pages')
        .update({ home_media_id: a.media_id, updated_at: new Date().toISOString() }).eq('id', page.id)
      if (error) throw new ActionError(error.message, 500)
      return null
    }
    case 'set_tab': {
      const hidden = new Set(page.hidden_tabs ?? [])
      if (a.visible) hidden.delete(a.tab)
      else hidden.add(a.tab)
      const { error } = await admin.from('customer_pages')
        .update({ hidden_tabs: PAGE_TABS.filter(t => hidden.has(t)), updated_at: new Date().toISOString() }).eq('id', page.id)
      if (error) throw new ActionError(error.message, 500)
      return null
    }
    case 'choose': {
      if (a.proposal_page_id && !loaded.proposalPages.some(p => p.id === a.proposal_page_id)) {
        throw new ActionError('That proposal page is not on this lead.', 404)
      }
      await admin.from('customer_pages').update({ chosen_proposal_page_id: a.proposal_page_id, updated_at: new Date().toISOString() }).eq('id', page.id)
      if (!a.proposal_page_id) return null
      const pp = loaded.proposalPages.find(p => p.id === a.proposal_page_id)
      return draft({ kind: 'chosen', name: pp.name })
    }
    case 'add_update': {
      if (!a.body && !a.photos.length) throw new ActionError('Write a note or add a photo.')
      const { data: u, error } = await admin.from('customer_page_updates')
        .insert({ customer_page_id: page.id, body: a.body, posted_by: userId }).select('id').single()
      if (error) throw new ActionError(error.message, 500)
      try {
        await savePhotos(admin, page, u.id, a.photos)
      } catch (e) {
        await admin.from('customer_page_updates').delete().eq('id', u.id)
        throw e
      }
      // Posting an Update is showing it, unless it is a draft (Fixer's) for the office to show.
      await insertItem(admin, page.id, { kind: 'update', update_id: u.id, shown: !a.hidden })
      return a.hidden ? null : draft({ kind: 'update', body: a.body })
    }
    case 'edit_update': {
      const u = loaded.updates.find(x => x.id === a.update_id)
      if (!u) throw new ActionError('That update no longer exists.', 404)
      if (!a.body && !a.photos.length) throw new ActionError('Write a note or add a photo.')
      await admin.from('customer_page_updates').update({ body: a.body, updated_at: new Date().toISOString() }).eq('id', u.id)
      await savePhotos(admin, page, u.id, a.photos)
      return draft({ kind: 'update', body: a.body })
    }
    case 'add_photo':
    case 'add_file': {
      const { id: mediaId, kind } = a.action === 'add_photo'
        ? { id: await savePhoto(admin, page, a.photo, a.caption, userId), kind: 'photo' as const }
        : await saveFolderFile(admin, page, a.drive_item_id, a.caption, userId, loaded.media)
      try {
        // Picking it is deciding: shown when the office says so, else hidden until someone shows it.
        await insertItem(admin, page.id, { kind, media_id: mediaId, shown: a.shown })
      } catch (e) {
        const m = (await loadMedia(admin, page.id)).find(x => x.id === mediaId)
        if (m) await deleteMedia(admin, m)
        throw e
      }
      return a.shown ? draft({ kind: 'changed' }) : null
    }
    case 'reorder': {
      const changes = sortOrderChanges(loaded.items, a.item_ids)
      if (!changes) throw new ActionError('The page changed while you were moving things. Try again.', 409)
      const now = new Date().toISOString()
      for (const c of changes) {
        const { error } = await admin.from('customer_page_items').update({ sort_order: c.sort_order, updated_at: now })
          .eq('id', c.id).eq('customer_page_id', page.id)
        if (error) throw new ActionError(error.message, 500)
      }
      // A new order is not worth an email.
      return null
    }
    case 'new_proposal': {
      // Proposals belong to a Lead (proposal_pages.lead_id), so a Job made without one has none.
      if (!page.lead_id) throw new ActionError('Proposals belong to a Lead, and this Job was made without one.')
      const pieces = a.pieces ?? [newPiece('intro'), newPiece('estimate')]
      const problem = piecesProblem(pieces, { assetIds: [], estimateIds: usableEstimateIds(loaded) })
      if (problem) throw new ActionError(problem)
      const name = a.name || `Option ${loaded.proposalPages.length + 1}`
      const { data: pp, error } = await admin.from('proposal_pages').insert({
        lead_id: page.lead_id, name, pieces, status: 'built', estimate_id: estimateOfPieces(pieces),
        sort_order: loaded.proposalPages.length, created_by: userId,
      }).select('id').single()
      if (error) throw new ActionError(error.message, 500)
      // Added hidden, like everything else: the office shows it when it's ready.
      await insertItem(admin, page.id, { kind: 'proposal', proposal_page_id: pp.id, shown: false })
      return null
    }
    case 'save_proposal': {
      const pp = loaded.proposalPages.find(p => p.id === a.proposal_page_id)
      if (!pp) throw new ActionError('That Proposal is not on this Lead.', 404)
      if (pp.has_html) throw new ActionError('This Proposal was written as its own page and can’t be edited in pieces.')
      const { data: files } = await admin.from('proposal_page_assets').select('id, bucket').eq('page_id', pp.id)
      const problem = piecesProblem(a.pieces, {
        assetIds: (files ?? []).filter(f => (f.bucket ?? PROPOSAL_MEDIA_BUCKET) === PROPOSAL_MEDIA_BUCKET).map(f => f.id),
        estimateIds: usableEstimateIds(loaded),
      })
      if (problem) throw new ActionError(problem)
      const { error } = await admin.from('proposal_pages').update({
        pieces: a.pieces,
        // The Estimate piece is the one the Contract comes from when this Proposal is chosen.
        estimate_id: estimateOfPieces(a.pieces),
        ...(a.name ? { name: a.name } : {}),
        ...(pp.status === 'brief' ? { status: 'built' } : {}),
        updated_at: new Date().toISOString(),
      }).eq('id', pp.id)
      if (error) throw new ActionError(error.message, 500)
      // Edits are saved as the office types: not worth an email each time.
      return null
    }
    case 'link_disable':
      await admin.from('customer_pages').update({ link_enabled: false }).eq('id', page.id)
      return null
    case 'link_enable':
      await admin.from('customer_pages').update({ link_enabled: true }).eq('id', page.id)
      return draft({ kind: 'link' })
    case 'link_replace': {
      const token = randomBytes(32).toString('hex')
      await admin.from('customer_pages').update({ public_token: token, link_enabled: true }).eq('id', page.id)
      // Old proposal links (and the old page's iframes) would otherwise lead to the new link.
      for (const pp of loaded.proposalPages) {
        await admin.from('proposal_pages').update({ public_token: randomBytes(32).toString('hex') }).eq('id', pp.id)
      }
      return emailDraft(admin, { ...page, public_token: token }, { kind: 'link' })
    }
  }
}

/** A hidden or removed Contract, or a removed Change Order, can't be signed anywhere, including its own older link. */
async function withdrawContract(admin: Admin, loaded: LoadedPage, item: ItemRow) {
  if (item.kind === 'change_order') {
    const co = loaded.changeOrders.find(x => x.id === item.change_order_id)
    if (co && co.status === 'submitted' && !co.signed_at) {
      await admin.from('change_orders').update({ status: 'draft', client_rejected_at: null }).eq('id', co.id).is('signed_at', null)
    }
    return
  }
  if (item.kind !== 'contract') return
  const c = loaded.contracts.find(x => x.id === item.contract_id)
  if (c?.status === 'draft' && c.estimate?.status === 'sent') {
    await admin.from('estimates').update({ status: 'draft' }).eq('id', c.estimate_id).eq('status', 'sent')
  }
}

async function insertItem(admin: Admin, pageId: string, row: Record<string, unknown>) {
  const { error } = await admin.from('customer_page_items').insert({ customer_page_id: pageId, sort_order: await nextSort(admin, pageId), ...row })
  if (error) throw new ActionError(error.message, 500)
}

// ─── "Email the customer?" ─────────────────────────────────────────────────────

type DraftEvent =
  | { kind: 'proposal'; name: string }
  | { kind: 'contract' }
  | { kind: 'change_order'; name: string }
  | { kind: 'estimate'; name: string }
  | { kind: 'update'; body: string }
  | { kind: 'chosen'; name: string }
  | { kind: 'changed' }
  | { kind: 'link' }

function itemEvent(loaded: LoadedPage, item: ItemRow): DraftEvent {
  if (item.kind === 'proposal') return { kind: 'proposal', name: loaded.proposalPages.find(p => p.id === item.proposal_page_id)?.name ?? 'your proposal' }
  if (item.kind === 'contract') return { kind: 'contract' }
  if (item.kind === 'change_order') {
    const co = loaded.changeOrders.find(x => x.id === item.change_order_id)
    return { kind: 'change_order', name: co ? `${co.co_number}: ${co.title}` : 'a change order' }
  }
  if (item.kind === 'estimate') {
    const e = loaded.estimates.find(x => x.id === item.estimate_id)
    return { kind: 'estimate', name: e ? estimateLabel(e) : 'your estimate' }
  }
  const u = loaded.updates.find(x => x.id === item.update_id)
  return { kind: 'update', body: u?.body ?? '' }
}

export async function customerContact(admin: Admin, page: CustomerPageRow) {
  const { data: lead } = page.lead_id
    ? await admin.from('leads').select('title, client_name, client_email').eq('id', page.lead_id).maybeSingle()
    : { data: null }
  let email = lead?.client_email ?? ''
  let name = lead?.client_name ?? ''
  let jobName: string | null = null
  if (page.job_id) {
    const { data: job } = await admin.from('jobs').select('name, client_name, client_email').eq('id', page.job_id).maybeSingle()
    email = job?.client_email || email
    name = job?.client_name || name
    jobName = job?.name || null
  }
  return { email: email.trim(), name: name.trim(), projectTitle: lead?.title ?? jobName ?? 'your project' }
}

const SIGN_OFF = 'JDC Remodeling\n(812) 637-2684'

export async function emailDraft(admin: Admin, page: CustomerPageRow, e: DraftEvent): Promise<EmailDraft> {
  const who = await customerContact(admin, page)
  const first = who.name.split(/ and |&|,/)[0].trim().split(/\s+/)[0] || 'there'
  const link = customerPageUrl(page.public_token)
  const lines: Record<DraftEvent['kind'], [string, string]> = {
    proposal: ['Your proposal from JDC Remodeling',
      `We’ve put ${'name' in e ? e.name : 'your proposal'} on your project page. Have a look, and you can leave a question right on any part of it:`],
    contract: ['Your contract is ready to sign',
      'Your contract is ready. You can read it and sign with your finger on your phone, right on your project page:'],
    change_order: ['A change order to sign',
      `We’ve put change order ${'name' in e ? e.name : ''} on your project page. You can read it and sign with your finger on your phone:`],
    estimate: ['Your estimate from JDC Remodeling',
      `We’ve put ${'name' in e ? `the estimate for ${e.name}` : 'your estimate'} on your project page. You can see everything it includes here:`],
    update: ['An update on your project',
      'We posted an update on your project. You can see it, with any photos, on your project page:'],
    chosen: ['Thank you for choosing JDC Remodeling',
      `Thank you for choosing ${'name' in e ? e.name : 'an option'}. We’ll get the contract ready, and you’ll find everything on your project page:`],
    changed: ['Your project page has been updated',
      'We’ve updated your project page. You can see it here:'],
    link: ['Your project page', 'Here is the link to your project page. Everything about your project is in one place, and there’s no password:'],
  }
  const [subject, intro] = lines[e.kind]
  return { to: who.email, subject, body: `Hello ${first},\n\n${intro}\n${link}\n\n${SIGN_OFF}` }
}

// ─── What the office panel shows ───────────────────────────────────────────────

export async function officeState(admin: Admin, loaded: LoadedPage) {
  const { page } = loaded
  const [{ data: emails }, who] = await Promise.all([
    admin.from('customer_page_emails').select('id, to_address, subject, status, error, sent_at, sender:sent_by ( full_name )')
      .eq('customer_page_id', page.id).order('sent_at', { ascending: false }).limit(20),
    customerContact(admin, page),
  ])
  const items = loaded.items.map(i => {
    if (i.kind === 'proposal') {
      const p = loaded.proposalPages.find(x => x.id === i.proposal_page_id)
      return {
        id: i.id, kind: i.kind, shown: i.shown, ref_id: i.proposal_page_id,
        label: p?.name ?? 'Proposal',
        detail: p?.built
          ? (p.estimate_id ? null : 'No Estimate in it yet, so choosing it can’t decide the Contract')
          : 'Not built yet',
        chosen: page.chosen_proposal_page_id === i.proposal_page_id,
        // Old-style Proposals open as their own page; piece-built ones are edited right here.
        preview: p?.has_html ? `/p/${p.public_token}` : null,
        proposal: p?.pieces ? {
          id: p.id,
          name: p.name,
          pieces: p.pieces as Piece[],
          files: loaded.proposalAssets.filter(f => f.page_id === p.id),
        } : null,
      }
    }
    if (i.kind === 'contract') {
      const c = loaded.contracts.find(x => x.id === i.contract_id)
      return {
        id: i.id, kind: i.kind, shown: i.shown, ref_id: i.contract_id,
        label: c?.estimate ? `Contract: ${estimateTitle(c.estimate)}` : 'Contract',
        detail: !c ? 'Missing' : c.status === 'signed'
          ? `Signed ${new Date(c.signed_at!).toLocaleDateString('en-US', { timeZone: 'America/New_York' })}`
          : c.problem ? `Not ready: ${c.problem}` : i.shown ? 'Waiting for the customer to sign' : 'Ready to show',
        chosen: false, preview: null,
      }
    }
    if (i.kind === 'change_order') {
      const co = loaded.changeOrders.find(x => x.id === i.change_order_id)
      const state = co ? customerStatus(co) : null
      return {
        id: i.id, kind: i.kind, shown: i.shown, ref_id: i.change_order_id,
        label: co ? `Change order ${co.co_number}: ${co.title}` : 'Change order',
        detail: !co ? 'Missing'
          : state === 'signed' ? `Signed ${new Date(co.signed_at!).toLocaleDateString('en-US', { timeZone: 'America/New_York' })}`
          : state === 'approved' ? 'Approved by the office (no customer signature)'
          : state === 'declined' ? 'The customer declined it. Hide and show it again to offer it again.'
          : co.status === 'voided' || co.status === 'rejected' ? `This change order is ${co.status}`
          : i.shown ? 'Waiting for the customer to sign' : 'Ready to show',
        chosen: false, preview: null,
      }
    }
    if (i.kind === 'estimate') {
      const e = loaded.estimates.find(x => x.id === i.estimate_id)
      return {
        id: i.id, kind: i.kind, shown: i.shown, ref_id: i.estimate_id,
        label: e ? `Estimate: ${estimateLabel(e)}` : 'Estimate',
        detail: !e ? 'Missing'
          : e.status === 'voided' ? 'This estimate is voided'
          : 'The customer sees each line’s cost code, description, quantity and unit, and one total. Never line prices.',
        chosen: false, preview: null,
      }
    }
    if (i.kind === 'photo' || i.kind === 'file') {
      const m = loaded.media.find(x => x.id === i.media_id)
      const url = m ? `/api/customer-pages/${page.id}/media/${m.id}` : null
      return {
        id: i.id, kind: i.kind, shown: i.shown, ref_id: i.media_id,
        label: m ? m.caption || m.file_name : i.kind === 'photo' ? 'Photo' : 'File',
        detail: !m ? 'Missing'
          : m.source === 'log_photo' ? `From the Daily Logs · ${m.file_name}`
          : m.source === 'job_folder' ? `From the job folder · ${m.file_name}`
          : 'Uploaded',
        chosen: false, preview: url,
        media: m && url ? { id: m.id, kind: m.kind, name: m.file_name, mime: m.mime_type, url } : null,
      }
    }
    const u = loaded.updates.find(x => x.id === i.update_id)
    return {
      id: i.id, kind: i.kind, shown: i.shown, ref_id: i.update_id,
      label: `Update · ${u ? new Date(u.posted_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }) : ''}`,
      detail: u?.body ? (u.body.length > 90 ? `${u.body.slice(0, 90)}…` : u.body) : null,
      chosen: false, preview: null,
      update: u ? {
        id: u.id,
        body: u.body,
        photos: loaded.photos.filter(p => p.update_id === u.id).map(p => ({
          id: p.id, source: p.source, storage_path: p.storage_path, log_photo_id: p.log_photo_id,
          url: `/api/customer-pages/${page.id}/photos/${p.id}`,
        })),
      } : null,
    }
  })
  return {
    id: page.id,
    lead_id: page.lead_id,
    job_id: page.job_id,
    link: customerPageUrl(page.public_token),
    path: `/c/${page.public_token}`,
    link_enabled: page.link_enabled,
    hidden_tabs: page.hidden_tabs ?? [],
    home_media_id: page.home_media_id ?? null,
    view_count: page.view_count,
    last_viewed_at: page.last_viewed_at,
    customer: who,
    email_enabled: customerEmailEnabled(),
    items,
    addable: {
      proposals: loaded.proposalPages.filter(p => !loaded.items.some(i => i.proposal_page_id === p.id))
        .map(p => ({ id: p.id, name: p.name, ready: p.built })),
      contracts: loaded.contracts.filter(c => !loaded.items.some(i => i.contract_id === c.id))
        .map(c => ({ id: c.id, label: c.estimate ? estimateTitle(c.estimate) : 'Contract', status: c.status })),
      change_orders: loaded.changeOrders
        .filter(c => c.status !== 'voided' && c.status !== 'rejected' && !loaded.items.some(i => i.change_order_id === c.id))
        .map(c => ({ id: c.id, label: `${c.co_number}: ${c.title}`, status: c.status })),
      estimates: loaded.estimates
        .filter(e => e.status !== 'voided' && !loaded.items.some(i => i.estimate_id === e.id))
        .map(e => ({ id: e.id, label: estimateLabel(e), status: e.status })),
    },
    has_job: Boolean(page.job_id),
    /** Proposals belong to a Lead: a Job made without one can't have them. */
    can_build_proposals: Boolean(page.lead_id),
    /** Every Estimate a Proposal can show (on the Lead or its Job, not voided). */
    estimates: loaded.estimates.filter(e => e.status !== 'voided').map(e => ({ id: e.id, label: estimateLabel(e), status: e.status })),
    emails: emails ?? [],
  }
}
