'use client'

import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, GripVertical, Home, LayoutList, Link2, Link2Off, Loader2, Megaphone, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { ProposalEditor } from './ProposalEditor'
import { builderRail, tabFor, type RailTab } from '@/lib/customerPages/builderRail'
import type { Item, State } from '../types'
import type { PageTab } from '@/lib/customerPages/view'
import type { CustomerPageHandle } from '../useCustomerPage'
import { headingFont } from './brand'
import type { Selection } from './BuilderRail'
import { SortableList } from './SortableList'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

const card = 'bg-white rounded-xl px-[18px] py-4'
const pill = 'inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#c3cad6] bg-white text-[13px] font-medium hover:bg-[#f2f4f7] disabled:opacity-50'

/**
 * The builder's middle area: the tab or item selected in the rail (issue #16). A tab lists its
 * items as cards to drag into order; an item has every office action for it: show / hide (for a
 * Contract or Change Order, showing is offering it for signing), mark chosen, edit an Update,
 * move up / down, take off the page.
 */
export function BuilderMiddle({ page, state, tab, item, firstName, canEdit, onSelect, onMove, onEditUpdate, onNewUpdate, onNewProposal }: {
  page: CustomerPageHandle
  state: State
  tab: RailTab<Item> | null
  item: Item | null
  firstName: string
  canEdit: boolean
  onSelect: (s: Selection) => void
  onMove: (id: string, toIndex: number) => void
  onEditUpdate: (item: Item) => void
  onNewUpdate: () => void
  onNewProposal: (() => void) | null
}) {
  return (
    <main className="px-8 py-6 flex flex-col gap-3.5 min-w-0" data-testid="builder-middle">
      {page.error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{page.error}</p>}
      {item ? (
        <ItemPane page={page} state={state} item={item} firstName={firstName} canEdit={canEdit} onMove={onMove} onEditUpdate={onEditUpdate} />
      ) : tab ? (
        <>
          <div className="flex items-center gap-3">
            <h1 className={`${headingFont.className} m-0 text-[34px] leading-tight flex-1`}>{tab.label}</h1>
            {page.busy && <Loader2 size={16} className="animate-spin text-[#465462]" />}
            {canEdit && tab.key === 'updates' && (
              <button type="button" onClick={onNewUpdate} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#f2b900] text-[#091b37] text-sm font-bold">
                <Megaphone size={14} /> Write an Update
              </button>
            )}
            {tab.key !== 'home' && <TabSwitch page={page} state={state} tab={tab.key} firstName={firstName} canEdit={canEdit} />}
            {tab.key === 'proposal' && onNewProposal && (
              <button type="button" disabled={page.busy !== null} onClick={onNewProposal} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#f2b900] text-[#091b37] text-sm font-bold disabled:opacity-50">
                <LayoutList size={14} /> Build a Proposal
              </button>
            )}
          </div>
          {tab.key !== 'home' && (state.hidden_tabs ?? []).includes(tab.key) && (
            <p className="text-sm text-[#5c4600] bg-[#fff4cc] rounded-lg px-3.5 py-2.5">
              This tab is turned off: {firstName} doesn’t see it or anything on it. Everything here stays as it is for when you turn it back on.
            </p>
          )}
          {tab.key === 'home' && <HomePane page={page} state={state} canEdit={canEdit} />}
          {tab.key !== 'home' && tab.items.length === 0 && (
            <p className={`${card} text-sm text-[#465462]`}>
              Nothing on this tab for {firstName} yet.
              {canEdit && (tab.key === 'updates' ? ' Write an Update to post one.' : ' Add something from “Not on the page yet” in the left rail, then show it.')}
            </p>
          )}
          {tab.key === 'estimate' && <p className="text-xs text-[#465462]">Once the Contract is shown, {firstName} also sees its Estimate here (no line prices, one total). The tab only appears for {firstName} when there is an Estimate on it.</p>}
          {tab.key === 'updates' && tab.items.length > 0 && <p className="text-xs text-[#465462]">Updates show newest first.</p>}
          {tab.key !== 'home' && tab.items.length > 1 && tab.key !== 'updates' && canEdit && (
            <p className="text-xs text-[#465462]">Drag to change the order {firstName} sees them in.</p>
          )}
          <SortableList items={tab.items} enabled={canEdit && tab.key !== 'updates' && !page.busy} onMove={onMove} className="flex flex-col gap-3">
            {(i, n, d) => (
              <div className={`${card} flex items-center gap-3 ${d.over ? 'ring-2 ring-[#f2b900]' : ''} ${d.dragging ? 'opacity-50' : ''}`}>
                {canEdit && tab.key !== 'updates' && <GripVertical size={18} className="text-[#8a94a3] shrink-0" aria-hidden />}
                <button type="button" onClick={() => onSelect({ itemId: i.id })} className="flex-1 min-w-0 text-left">
                  <span className="block text-xs text-[#465462]">{KIND_LABEL[i.kind]}{i.chosen && ' · Chosen'}</span>
                  <b className="text-[15px]">{i.label}</b>
                  {i.detail && <span className="block text-sm text-[#465462] truncate">{i.detail}</span>}
                </button>
                {canEdit && tab.key !== 'updates' && (
                  <MoveButtons disabled={page.busy !== null} first={n === 0} last={n === tab.items.length - 1} onMove={to => onMove(i.id, n + to)} />
                )}
              </div>
            )}
          </SortableList>
        </>
      ) : null}
    </main>
  )
}

const KIND_LABEL: Record<Item['kind'], string> = {
  proposal: 'Proposal', estimate: 'Estimate · no line prices', contract: 'Contract', change_order: 'Change Order', update: 'Update',
  photo: 'Photo', file: 'File',
}

/** What showing an item does, in the office's words. */
function showHint(kind: Item['kind'], firstName: string) {
  if (kind === 'contract') return `Showing the Contract offers it to ${firstName} for signing. Hiding it takes it back.`
  if (kind === 'change_order') return `Showing a Change Order offers it to ${firstName} for signing. Hiding it takes it back.`
  if (kind === 'estimate') return `${firstName} sees each line’s cost code, description, quantity and unit under its Phase, and one total. Never line prices.`
  if (kind === 'update') return 'Posting an Update shows it. Hide it to take it down without deleting it.'
  if (kind === 'proposal') return `Mark the one ${firstName} picks as Chosen: its Estimate is the one the Contract comes from.`
  if (kind === 'photo') return `${firstName} sees it on the Documents tab and can open it full size.`
  if (kind === 'file') return `${firstName} can open or download it on the Documents tab. It is a copy: changing the file in the job folder doesn’t change it here.`
  return null
}

function MoveButtons({ disabled, first, last, onMove }: { disabled: boolean; first: boolean; last: boolean; onMove: (by: -1 | 1) => void }) {
  return (
    <span className="flex gap-1 shrink-0">
      <button type="button" aria-label="Move up" disabled={disabled || first} onClick={() => onMove(-1)} className="w-8 h-8 rounded-full border border-[#c3cad6] flex items-center justify-center hover:bg-[#f2f4f7] disabled:opacity-30">
        <ArrowUp size={14} />
      </button>
      <button type="button" aria-label="Move down" disabled={disabled || last} onClick={() => onMove(1)} className="w-8 h-8 rounded-full border border-[#c3cad6] flex items-center justify-center hover:bg-[#f2f4f7] disabled:opacity-30">
        <ArrowDown size={14} />
      </button>
    </span>
  )
}

/** Turn a Client tab off or back on, by hand. */
function TabSwitch({ page, state, tab, firstName, canEdit }: { page: CustomerPageHandle; state: State; tab: PageTab; firstName: string; canEdit: boolean }) {
  const on = !(state.hidden_tabs ?? []).includes(tab)
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={!canEdit || page.busy !== null}
      onClick={() => page.act(`tab-${tab}`, { action: 'set_tab', tab, visible: !on })}
      title={on ? `Turn this tab off: ${firstName} won’t see it` : `Turn this tab back on for ${firstName}`}
      className={pill}
    >
      {on ? <Eye size={14} /> : <EyeOff size={14} />}
      {on ? `Tab on for ${firstName}` : 'Tab off'}
    </button>
  )
}

function ItemPane({ page, state, item, firstName, canEdit, onMove, onEditUpdate }: {
  page: CustomerPageHandle
  state: State
  item: Item
  firstName: string
  canEdit: boolean
  onMove: (id: string, toIndex: number) => void
  onEditUpdate: (item: Item) => void
}) {
  const busy = page.busy !== null
  const signable = item.kind === 'contract' || item.kind === 'change_order'
  const siblings = builderRail(state.items).tabs.find(t => t.key === tabFor(item.kind))!.items
  const at = siblings.findIndex(i => i.id === item.id)
  const hint = showHint(item.kind, firstName)
  const toggle = () => page.act(`vis-${item.id}`, { action: item.shown ? 'hide' : 'show', item_id: item.id })

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className={`${headingFont.className} m-0 text-[34px] leading-tight flex-1 min-w-0`}>{item.label}</h1>
        {page.busy && <Loader2 size={16} className="animate-spin text-[#465462]" />}
        {item.kind === 'proposal' && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={item.chosen}
              disabled={!canEdit || busy}
              onChange={() => page.act(`choose-${item.id}`, { action: 'choose', proposal_page_id: item.chosen ? null : item.ref_id })}
              className="w-5 h-5 accent-[#091b37]"
            />
            Chosen
          </label>
        )}
      </div>

      <div className={`${card} flex flex-col gap-3 ${item.shown ? 'border-2 border-[#f2b900]' : 'border-2 border-dashed border-[#c3cad6]'}`} data-testid="builder-item">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${item.shown ? 'text-[#091b37]' : 'text-[#465462]'}`}>
            {item.shown ? <Eye size={16} /> : <EyeOff size={16} />}
            {item.shown ? (signable ? `Offered to ${firstName} for signing` : `${firstName} sees this`) : `Hidden from ${firstName}`}
          </span>
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={toggle}
              className={item.shown ? pill : 'inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#091b37] text-white text-[13px] font-bold hover:bg-[#1c3157] disabled:opacity-50'}
            >
              {item.shown ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> {signable ? `Show for signing` : `Show to ${firstName}`}</>}
            </button>
          )}
          {canEdit && item.shown && item.kind !== 'update' && siblings.length > 1 && (
            <span className="ml-auto flex items-center gap-2 text-xs text-[#465462]">
              {at + 1} of {siblings.length} on the tab
              <MoveButtons disabled={busy} first={at === 0} last={at === siblings.length - 1} onMove={by => onMove(item.id, at + by)} />
            </span>
          )}
        </div>
        {hint && <p className="text-xs text-[#465462]">{hint}</p>}
      </div>

      {/* Keyed on its pieces too, so a draft Fixer just laid out (#21) opens fresh. */}
      {item.proposal && <ProposalEditor key={`${item.proposal.id}:${item.proposal.pieces.map(p => p.id).join(',')}`} page={page} state={state} item={item} firstName={firstName} canEdit={canEdit} />}

      <div className={`${card} flex flex-col gap-2`}>
        <span className="text-xs text-[#465462]">{KIND_LABEL[item.kind]}</span>
        {item.detail && <p className="text-sm text-[#2b3644]">{item.detail}</p>}
        {item.update && <p className="text-sm text-[#2b3644] whitespace-pre-wrap">{item.update.body || <i>No note, photos only.</i>}</p>}
        {item.update && item.update.photos.length > 0 && (
          <div className="grid grid-cols-4 gap-2">
            {item.update.photos.map(ph => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={ph.id ?? ph.url} src={ph.url} alt="Update photo" className="w-full aspect-square object-cover rounded-lg" />
            ))}
          </div>
        )}
        {item.media?.kind === 'photo' && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.media.url} alt={item.label} className="max-h-80 w-auto self-start rounded-lg object-contain" />
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          {item.preview && (
            <a href={item.preview} target="_blank" rel="noopener noreferrer" className={pill}>
              <ExternalLink size={13} /> Open
            </a>
          )}
          {canEdit && item.media?.kind === 'photo' && (
            state.home_media_id === item.media.id ? (
              <button type="button" disabled={busy} onClick={() => page.act('home-photo', { action: 'set_home_photo', media_id: null })} className={`${pill} border-[#f2b900]`}>
                <Home size={13} /> Home photo · use automatic instead
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => page.act('home-photo', { action: 'set_home_photo', media_id: item.media!.id })} className={pill}>
                <Home size={13} /> Use as Home photo
              </button>
            )
          )}
          {canEdit && item.kind === 'update' && item.update && (
            <button type="button" onClick={() => onEditUpdate(item)} className={pill}>
              <Pencil size={13} /> Edit update
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => page.act(`rm-${item.id}`, { action: 'remove', item_id: item.id },
                item.kind === 'update' ? 'Delete this update? It will be gone for good.'
                  : item.kind === 'photo' || item.kind === 'file' ? `Take "${item.label}" off the page? The Daily Log and job folder keep their own copy.`
                  : `Take "${item.label}" off the page? Nothing else is deleted.`)}
              className={`${pill} text-red-700 hover:bg-red-50`}
            >
              <Trash2 size={13} /> {item.kind === 'update' ? 'Delete update' : 'Take off the page'}
            </button>
          )}
        </div>
      </div>
    </>
  )
}

function HomePane({ page, state, canEdit }: { page: CustomerPageHandle; state: State; canEdit: boolean }) {
  const home = state.home_media_id ? state.items.find(i => i.media?.id === state.home_media_id) : null
  return (
    <>
      <div className={`${card} flex flex-col gap-2`}>
        <span className="text-xs text-[#465462]">Home photo</span>
        {home?.media ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={home.media.url} alt={home.label} className="max-h-48 w-auto self-start rounded-lg object-cover" />
            {canEdit && (
              <button type="button" disabled={page.busy !== null} onClick={() => page.act('home-photo', { action: 'set_home_photo', media_id: null })} className="self-start text-xs text-[#465462] hover:text-[#091b37]">
                Use automatic instead
              </button>
            )}
          </>
        ) : (
          <p className="text-sm text-[#465462]">
            Automatic: the first picture in the first shown Proposal, else plain navy. To pick one, add a photo (Add photos, or a picture from the job folder), open it and press “Use as Home photo”. It shows on Home even if the photo itself stays hidden.
          </p>
        )}
      </div>
      <div className={`${card} flex flex-col gap-2`}>
        <span className="text-xs text-[#465462]">The link</span>
        {state.link_enabled
          ? <code className="truncate rounded bg-[#f2f4f7] px-2 py-1.5 text-xs text-[#465462]">{state.link}</code>
          : <p className="text-sm text-red-700">The link is turned off. The Client can’t open the page.</p>}
        <p className="text-sm text-[#465462]">
          {state.view_count > 0 && state.last_viewed_at
            ? `Opened ${state.view_count}× · last ${when(state.last_viewed_at)}`
            : 'Not opened by the Client yet'}
        </p>
        {canEdit && (
          <div className="flex flex-wrap gap-3 text-xs">
            {state.link_enabled ? (
              <button type="button" onClick={() => page.act('link', { action: 'link_disable' }, 'Turn the link off? The customer won’t be able to open the page until you turn it back on.')} className="inline-flex items-center gap-1 text-[#465462] hover:text-red-700">
                <Link2Off size={12} /> Turn link off
              </button>
            ) : (
              <button type="button" onClick={() => page.act('link', { action: 'link_enable' })} className="inline-flex items-center gap-1 text-[#465462] hover:text-[#091b37]">
                <Link2 size={12} /> Turn link back on
              </button>
            )}
            <button type="button" onClick={() => page.act('link', { action: 'link_replace' }, 'Make a new link? The old link (and any old proposal links) will stop working for the customer.')} className="inline-flex items-center gap-1 text-[#465462] hover:text-[#091b37]">
              <RefreshCw size={12} /> Make a new link
            </button>
          </div>
        )}
      </div>
      {state.emails.length > 0 && (
        <details className={`${card} text-xs text-[#465462]`}>
          <summary className="cursor-pointer">Emails to the Client ({state.emails.length})</summary>
          <ul className="space-y-1 pt-2">
            {state.emails.map(e => (
              <li key={e.id}>{when(e.sent_at)} · {e.subject} → {e.to_address} {e.status === 'failed' && <span className="text-red-600">(failed: {e.error})</span>}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}
