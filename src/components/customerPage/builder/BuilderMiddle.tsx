'use client'

import { useState } from 'react'
import { ExternalLink, Link2, Link2Off, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import type { RailTab } from '@/lib/customerPages/builderRail'
import type { Item, State } from '../types'
import type { CustomerPageHandle } from '../useCustomerPage'
import { AddMenu } from '../parts'
import { headingFont } from './brand'
import type { Selection } from './BuilderRail'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

const card = 'bg-white rounded-xl px-[18px] py-4'

/**
 * The builder's middle area: what's selected in the rail. For now it carries the old panel's
 * actions (show / hide, chosen, edit an Update, remove, add); #16 turns it into the full editor.
 */
export function BuilderMiddle({ page, state, tab, item, firstName, canEdit, onSelect, onEditUpdate, onNewUpdate }: {
  page: CustomerPageHandle
  state: State
  tab: RailTab<Item> | null
  item: Item | null
  firstName: string
  canEdit: boolean
  onSelect: (s: Selection) => void
  onEditUpdate: (item: Item) => void
  onNewUpdate: () => void
}) {
  return (
    <main className="px-8 py-6 flex flex-col gap-3.5 min-w-0" data-testid="builder-middle">
      {page.error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{page.error}</p>}
      {item ? (
        <ItemPane page={page} item={item} firstName={firstName} canEdit={canEdit} onEditUpdate={onEditUpdate} />
      ) : tab ? (
        <>
          <h1 className={`${headingFont.className} m-0 text-[34px] leading-tight`}>{tab.label}</h1>
          {tab.key === 'home' && <HomePane page={page} state={state} canEdit={canEdit} />}
          {tab.key !== 'home' && tab.items.length === 0 && (
            <p className={`${card} text-sm text-[#465462]`}>Nothing on this tab yet. {canEdit && 'Add something below, then show it.'}</p>
          )}
          {tab.items.map(i => (
            <button key={i.id} type="button" onClick={() => onSelect({ itemId: i.id })} className={`${card} text-left hover:ring-2 hover:ring-[#f2b900]`}>
              <span className="block text-xs text-[#465462]">{KIND_LABEL[i.kind]}</span>
              <b className="text-[15px]">{i.label}</b>
              {i.detail && <span className="block text-sm text-[#465462] truncate">{i.detail}</span>}
            </button>
          ))}
        </>
      ) : null}
      {canEdit && <AddRow page={page} state={state} onNewUpdate={onNewUpdate} />}
    </main>
  )
}

const KIND_LABEL: Record<Item['kind'], string> = {
  proposal: 'Proposal', estimate: 'Estimate · no line prices', contract: 'Contract', change_order: 'Change Order', update: 'Update',
}

function ItemPane({ page, item, firstName, canEdit, onEditUpdate }: {
  page: CustomerPageHandle
  item: Item
  firstName: string
  canEdit: boolean
  onEditUpdate: (item: Item) => void
}) {
  const busy = page.busy !== null
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className={`${headingFont.className} m-0 text-[34px] leading-tight flex-1 min-w-0`}>{item.label}</h1>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={item.shown}
            disabled={!canEdit || busy}
            onChange={() => page.act(`vis-${item.id}`, { action: item.shown ? 'hide' : 'show', item_id: item.id })}
            className="w-5 h-5 accent-[#091b37]"
          />
          Shown to {firstName}
        </label>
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
        {page.busy && <Loader2 size={16} className="animate-spin text-[#465462]" />}
      </div>

      <div className={`${card} flex flex-col gap-2`}>
        <span className="text-xs text-[#465462]">{KIND_LABEL[item.kind]}</span>
        {item.detail && <p className="text-sm text-[#2b3644]">{item.detail}</p>}
        {item.update && <p className="text-sm text-[#2b3644] whitespace-pre-wrap">{item.update.body}</p>}
        <div className="flex flex-wrap gap-2 pt-1">
          {item.preview && (
            <a href={item.preview} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#c3cad6] text-[13px] font-medium hover:bg-[#f2f4f7]">
              <ExternalLink size={13} /> Open
            </a>
          )}
          {canEdit && item.kind === 'update' && item.update && (
            <button type="button" onClick={() => onEditUpdate(item)} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#c3cad6] text-[13px] font-medium hover:bg-[#f2f4f7]">
              <Pencil size={13} /> Edit update
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => page.act(`rm-${item.id}`, { action: 'remove', item_id: item.id },
                item.kind === 'update' ? 'Delete this update? It will be gone for good.' : `Take "${item.label}" off the page? Nothing else is deleted.`)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#c3cad6] text-[13px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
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
  return (
    <>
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

function AddRow({ page, state, onNewUpdate }: { page: CustomerPageHandle; state: State; onNewUpdate: () => void }) {
  const [adding, setAdding] = useState(false)
  return (
    <div className="border-2 border-dashed border-[#c3cad6] rounded-xl px-[18px] py-3.5">
      {adding ? (
        <AddMenu
          state={state}
          busy={page.busy}
          onClose={() => setAdding(false)}
          onAdd={async body => { if (await page.act('add', body)) setAdding(false) }}
          onNewUpdate={() => { setAdding(false); onNewUpdate() }}
        />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 text-sm font-bold">
          <Plus size={15} /> Add to page
        </button>
      )}
    </div>
  )
}
