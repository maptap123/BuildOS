// What the Homeowner may see on their Customer Page. Pure: the office's choices go in,
// the page comes out. Nothing here changes what is shown; only office actions do.
// The one derived thing is the "Needs your attention" notice.

export type ItemKind = 'proposal' | 'contract' | 'update' | 'change_order'

export interface PageItem {
  id: string
  kind: ItemKind
  shown: boolean
  sort_order: number
  /** The Proposal Page, Contract, Update or Change Order this item puts on the page. */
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
export interface UpdateRef { id: string; body: string; posted_at: string; photo_ids: string[] }

export interface CustomerPageData {
  items: PageItem[]
  proposals: Record<string, ProposalRef>
  contracts: Record<string, ContractRef>
  updates: Record<string, UpdateRef>
  change_orders: Record<string, ChangeOrderRef>
  chosen_proposal_page_id: string | null
}

export interface AttentionItem { kind: 'sign_contract' | 'sign_change_order'; text: string; ref_id?: string }

export interface CustomerView {
  attention: AttentionItem[]
  proposals: (ProposalRef & { chosen: boolean })[]
  contract: ContractRef | null
  updates: UpdateRef[]
  changeOrders: ChangeOrderRef[]
  allowsPhoto: (photoId: string) => boolean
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

  const attention: AttentionItem[] = []
  if (contract && contract.status === 'draft') attention.push({ kind: 'sign_contract', text: 'Sign your contract' })
  for (const co of changeOrders) {
    if (co.status === 'awaiting') {
      attention.push({ kind: 'sign_change_order', text: `Sign change order ${co.co_number}: ${co.title}`, ref_id: co.id })
    }
  }

  const photos = new Set(updates.flatMap(u => u.photo_ids))
  return { attention, proposals, contract, updates, changeOrders, allowsPhoto: id => photos.has(id) }
}
