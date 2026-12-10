'use client'

import { ExternalLink, FileText, GripVertical, Image as ImageIcon, LayoutList, Megaphone, Plus } from 'lucide-react'
import { notYetAdded, type Addable, type AddableRow, type Rail, type RailTabKey } from '@/lib/customerPages/builderRail'
import type { Item } from '../types'
import { CopyCustomerLinkButton } from '../CopyCustomerLinkButton'
import { SortableList } from './SortableList'

/** What the middle shows: a tab, an item on the page, or one just added (found by what it puts on the page). */
export type Selection = { tab: RailTabKey } | { itemId: string } | { refId: string }

const isTab = (s: Selection, key: RailTabKey) => 'tab' in s && s.tab === key
const isItem = (s: Selection, id: string) => 'itemId' in s && s.itemId === id

/**
 * The navy left rail: the Client's page tabs and their items (drag to reorder), the Hidden list,
 * what the Lead or Job has that isn't on the page yet, then Preview and Copy link.
 */
export function BuilderRail({ rail, hiddenTabs, addable, selection, onSelect, onMove, onAdd, onNewUpdate, onNewProposal, onAddMedia, canEdit, busy, clientName, firstName, link, path, linkEnabled }: {
  rail: Rail<Item>
  /** Tabs the office turned off: marked Off here. */
  hiddenTabs: readonly string[]
  addable: Addable
  selection: Selection
  onSelect: (s: Selection) => void
  onMove: (id: string, toIndex: number) => void
  onAdd: (row: AddableRow) => void
  onNewUpdate: () => void
  /** Null where Proposals can't be built (a Job made without a Lead). */
  onNewProposal: (() => void) | null
  /** Photos from the Daily Logs or uploaded, or files from the Job's folder (issue #18). */
  onAddMedia: (kind: 'photo' | 'file') => void
  canEdit: boolean
  busy: string | null
  clientName: string
  firstName: string
  link: string
  path: string
  linkEnabled: boolean
}) {
  const row = 'w-full text-left px-3 py-2.5 rounded-lg text-sm flex justify-between gap-2 transition-colors'
  const toAdd = notYetAdded(addable)
  return (
    <aside className="bg-[#091b37] text-white px-4 py-5 flex flex-col gap-3 min-h-[640px]" data-testid="builder-rail">
      <div className="flex flex-col">
        <span className="text-xs text-[#b9c3d3]">Customer Page</span>
        <b className="text-[15px] truncate">{clientName || 'No client name yet'}</b>
      </div>

      <p className="mt-2 text-xs uppercase tracking-[1.5px] text-[#b9c3d3]">{firstName}’s tabs</p>
      <nav className="flex flex-col gap-1.5" aria-label="Customer Page tabs">
        {rail.tabs.map(t => (
          <div key={t.key} className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => onSelect({ tab: t.key })}
              aria-current={isTab(selection, t.key) ? 'true' : undefined}
              className={`${row} ${isTab(selection, t.key) ? 'bg-[#f2b900] text-[#091b37] font-bold' : 'bg-[#1c3157] hover:bg-[#24406e]'}`}
            >
              <span className={hiddenTabs.includes(t.key) ? 'line-through opacity-70' : ''}>{t.label}</span>
              {t.key !== 'home' && (hiddenTabs.includes(t.key)
                ? <span className="text-[11px] font-bold uppercase tracking-wide">Off</span>
                : <span className={isTab(selection, t.key) ? '' : 'text-[#b9c3d3]'}>{t.items.length}</span>)}
            </button>
            <SortableList items={t.items} enabled={canEdit && t.key !== 'updates' && !busy} onMove={onMove} className="flex flex-col gap-1">
              {(i, _n, d) => (
                <button
                  type="button"
                  onClick={() => onSelect({ itemId: i.id })}
                  aria-current={isItem(selection, i.id) ? 'true' : undefined}
                  className={`ml-3 w-[calc(100%-0.75rem)] text-left px-2 py-1.5 rounded-md text-[13px] flex items-center gap-1.5 ${d.over ? 'ring-2 ring-[#f2b900]' : ''} ${d.dragging ? 'opacity-50' : ''} ${isItem(selection, i.id) ? 'bg-[#f2b900] text-[#091b37] font-bold' : 'text-[#c9d1dd] hover:bg-[#1c3157]'}`}
                >
                  {canEdit && t.key !== 'updates' && <GripVertical size={12} className="shrink-0 opacity-60" aria-hidden />}
                  <span className="truncate">{i.label}</span>
                </button>
              )}
            </SortableList>
          </div>
        ))}
      </nav>

      <p className="mt-2 text-xs uppercase tracking-[1.5px] text-[#b9c3d3]">Hidden from {firstName}</p>
      <div className="flex flex-col gap-1.5" data-testid="builder-hidden">
        {rail.hidden.length === 0 && <p className="text-[13px] text-[#8a97ab]">Nothing hidden.</p>}
        {rail.hidden.map(i => (
          <button
            key={i.id}
            type="button"
            onClick={() => onSelect({ itemId: i.id })}
            aria-current={isItem(selection, i.id) ? 'true' : undefined}
            className={`text-left px-3 py-2 rounded-lg text-sm truncate border border-dashed ${isItem(selection, i.id) ? 'border-[#f2b900] text-white' : 'border-[#34496d] text-[#c9d1dd] hover:bg-[#1c3157]'}`}
          >
            {i.label}
          </button>
        ))}
      </div>

      {canEdit && (
        <>
          <p className="mt-2 text-xs uppercase tracking-[1.5px] text-[#b9c3d3]">Not on the page yet</p>
          <div className="flex flex-col gap-1.5" data-testid="builder-addable">
            <button
              type="button"
              onClick={onNewUpdate}
              className="text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2 text-[#c9d1dd] hover:bg-[#1c3157]"
            >
              <Megaphone size={14} className="text-[#f2b900] shrink-0" /> Write an Update
            </button>
            {onNewProposal && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={onNewProposal}
                className="text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2 text-[#c9d1dd] hover:bg-[#1c3157] disabled:opacity-50"
              >
                <LayoutList size={14} className="text-[#f2b900] shrink-0" /> Build a Proposal
              </button>
            )}
            <button
              type="button"
              onClick={() => onAddMedia('photo')}
              className="text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2 text-[#c9d1dd] hover:bg-[#1c3157]"
            >
              <ImageIcon size={14} className="text-[#f2b900] shrink-0" /> Add photos
            </button>
            <button
              type="button"
              onClick={() => onAddMedia('file')}
              className="text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2 text-[#c9d1dd] hover:bg-[#1c3157]"
            >
              <FileText size={14} className="text-[#f2b900] shrink-0" /> Add files from the job folder
            </button>
            {toAdd.map(r => (
              <button
                key={r.key}
                type="button"
                disabled={!r.ready || busy !== null}
                onClick={() => onAdd(r)}
                title={r.ready ? `Add it to the page, hidden from ${firstName}` : undefined}
                className="text-left px-3 py-2 rounded-lg text-sm flex items-start gap-2 text-[#c9d1dd] hover:bg-[#1c3157] disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <Plus size={14} className="text-[#f2b900] shrink-0 mt-0.5" />
                <span className="min-w-0">
                  <span className="block truncate">{r.label}</span>
                  {r.note && <span className="block text-[11px] text-[#8a97ab]">{r.note}</span>}
                </span>
              </button>
            ))}
            {toAdd.length === 0 && <p className="text-[13px] text-[#8a97ab]">Everything else is already on the page.</p>}
            <p className="text-[11px] text-[#8a97ab] leading-snug">Added things start hidden. Nothing shows to {firstName} until you show it.</p>
          </div>
        </>
      )}

      <div className="mt-auto pt-4 flex flex-col gap-2">
        <a
          href={path}
          target="_blank"
          rel="noopener noreferrer"
          className="h-[42px] rounded-lg border border-[#34496d] text-white text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-[#1c3157]"
        >
          <ExternalLink size={14} /> Preview as {firstName}
        </a>
        {linkEnabled ? (
          <CopyCustomerLinkButton
            link={link}
            label="Copy link"
            className="h-[42px] rounded-lg bg-white text-[#091b37] text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#f2f4f7] disabled:opacity-60"
          />
        ) : (
          <p className="text-xs text-[#f2b900] text-center">The link is turned off.</p>
        )}
      </div>
    </aside>
  )
}
