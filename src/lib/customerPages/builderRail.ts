import type { ItemKind } from './view'

// The builder's left rail (issue #15): the Client's page tabs with the items each one shows,
// then everything the Client can't see under "Hidden". Home has no items of its own: it
// summarizes the other tabs for the Client.

export type RailTabKey = 'home' | 'proposal' | 'documents' | 'updates'

export interface RailItem { id: string; kind: ItemKind; shown: boolean; label: string }
export interface RailTab<T extends RailItem = RailItem> { key: RailTabKey; label: string; items: T[] }
export interface Rail<T extends RailItem = RailItem> { tabs: RailTab<T>[]; hidden: T[] }

const TAB_FOR: Record<ItemKind, RailTabKey> = {
  proposal: 'proposal',
  estimate: 'proposal',
  contract: 'documents',
  change_order: 'documents',
  update: 'updates',
}

export function builderRail<T extends RailItem>(items: readonly T[]): Rail<T> {
  const shown = (key: RailTabKey) => items.filter(i => i.shown && TAB_FOR[i.kind] === key)
  const proposals = shown('proposal')
  return {
    tabs: [
      { key: 'home', label: 'Home', items: [] },
      { key: 'proposal', label: proposals.length > 1 ? 'Proposals' : 'Proposal', items: proposals },
      { key: 'documents', label: 'Documents', items: shown('documents') },
      { key: 'updates', label: 'Updates', items: shown('updates') },
    ],
    hidden: items.filter(i => !i.shown),
  }
}
