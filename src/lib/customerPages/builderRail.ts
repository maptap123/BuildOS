import type { ItemKind } from './view'

// The builder's left rail (issue #15): the Client's page tabs with the items each one shows,
// then everything the Client can't see under "Hidden". Home has no items of its own: it
// summarizes the other tabs for the Client.

export type RailTabKey = 'home' | 'proposal' | 'estimate' | 'documents' | 'updates'

export interface RailItem { id: string; kind: ItemKind; shown: boolean; label: string }
export interface RailTab<T extends RailItem = RailItem> { key: RailTabKey; label: string; items: T[] }
export interface Rail<T extends RailItem = RailItem> { tabs: RailTab<T>[]; hidden: T[] }

const TAB_FOR: Record<ItemKind, RailTabKey> = {
  proposal: 'proposal',
  estimate: 'estimate',
  contract: 'documents',
  change_order: 'documents',
  photo: 'documents',
  file: 'documents',
  update: 'updates',
}

export const tabFor = (kind: ItemKind): RailTabKey => TAB_FOR[kind]

/**
 * Drag to reorder (issue #16): moves a shown item to `toIndex` among the shown items of its own
 * tab, leaving every other item where it was. Returns the whole page's new order (item ids),
 * which the office saves as sort_order. Hidden or unknown items keep the order as it is.
 */
export function moveInTab<T extends RailItem>(items: readonly T[], movedId: string, toIndex: number): string[] {
  const ids = items.map(i => i.id)
  const moved = items.find(i => i.id === movedId)
  if (!moved || !moved.shown) return ids
  const inTab = (i: T) => i.shown && TAB_FOR[i.kind] === TAB_FOR[moved.kind]
  const slots = items.flatMap((i, n) => (inTab(i) ? [n] : []))
  const order = items.filter(inTab).filter(i => i.id !== movedId)
  order.splice(Math.max(0, Math.min(toIndex, order.length)), 0, moved)
  slots.forEach((slot, n) => { ids[slot] = order[n].id })
  return ids
}

/**
 * The sort_order writes that put a page's items in `ids` order (0, 1, 2…), only for items whose
 * number changes. Null when `ids` isn't exactly this page's items, each once.
 */
export function sortOrderChanges(current: readonly { id: string; sort_order: number }[], ids: readonly string[]) {
  const known = new Set(current.map(i => i.id))
  if (ids.length !== current.length || new Set(ids).size !== ids.length || ids.some(id => !known.has(id))) return null
  const was = new Map(current.map(i => [i.id, i.sort_order]))
  return ids.flatMap((id, n) => (was.get(id) === n ? [] : [{ id, sort_order: n }]))
}

export interface Addable {
  proposals: { id: string; name: string; ready: boolean }[]
  contracts: { id: string; label: string; status: string }[]
  change_orders: { id: string; label: string; status: string }[]
  estimates?: { id: string; label: string; status: string }[]
}
export interface AddableRow {
  key: string
  tab: RailTabKey
  label: string
  note: string | null
  /** A Proposal page that hasn't been built yet can't be added. */
  ready: boolean
  /** The office action that adds it, hidden. */
  add: Record<string, string>
}

/** The rail's "Not on the page yet": what the Lead or Job has that the page doesn't, by the tab it would go on. */
export function notYetAdded(a: Addable): AddableRow[] {
  return [
    ...a.proposals.map(p => ({
      key: `pp-${p.id}`, tab: 'proposal' as const, label: `Proposal: ${p.name}`, note: p.ready ? null : 'Not built yet', ready: p.ready,
      add: { action: 'add_proposal', proposal_page_id: p.id },
    })),
    ...(a.estimates ?? []).map(e => ({
      key: `e-${e.id}`, tab: 'estimate' as const, label: `Estimate: ${e.label}`, note: 'No line prices, one total', ready: true,
      add: { action: 'add_estimate', estimate_id: e.id },
    })),
    ...a.contracts.map(c => ({
      key: `k-${c.id}`, tab: 'documents' as const, label: `Contract: ${c.label}`, note: c.status === 'signed' ? 'Signed' : null, ready: true,
      add: { action: 'add_contract', contract_id: c.id },
    })),
    ...a.change_orders.map(c => ({
      key: `co-${c.id}`, tab: 'documents' as const, label: `Change order ${c.label}`, note: c.status === 'approved' ? 'Approved' : null, ready: true,
      add: { action: 'add_change_order', change_order_id: c.id },
    })),
  ]
}

export function builderRail<T extends RailItem>(items: readonly T[]): Rail<T> {
  const shown = (key: RailTabKey) => items.filter(i => i.shown && TAB_FOR[i.kind] === key)
  const proposals = shown('proposal')
  return {
    tabs: [
      { key: 'home', label: 'Home', items: [] },
      { key: 'proposal', label: proposals.length > 1 ? 'Proposals' : 'Proposal', items: proposals },
      // The Client also sees the Contract's Estimate here, by itself, once the Contract is shown.
      { key: 'estimate', label: 'Estimate', items: shown('estimate') },
      { key: 'documents', label: 'Documents', items: shown('documents') },
      // The Client sees Updates newest first, and they're posted in page order.
      { key: 'updates', label: 'Updates', items: shown('updates').reverse() },
    ],
    hidden: items.filter(i => !i.shown),
  }
}
