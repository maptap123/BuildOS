'use client'

import { useState } from 'react'
import { builderRail, moveInTab, type AddableRow } from '@/lib/customerPages/builderRail'
import type { Item, State } from '../types'
import type { CustomerPageHandle } from '../useCustomerPage'
import { EmailPrompt, UpdateEditor } from '../parts'
import { bodyFont, clientFirstName } from './brand'
import { BuilderRail, type Selection } from './BuilderRail'
import { BuilderMiddle } from './BuilderMiddle'
import { BuilderPreview } from './BuilderPreview'
import { FixerPanel } from './FixerPanel'
import { MediaPicker } from './MediaPicker'

/**
 * The Customer Page builder on a computer (issue #16, look C from #11): navy rail with the
 * Client's tabs, the Hidden list and what's not on the page yet | the selected item | a live
 * phone-sized preview of the real Client page, and Draft with Fixer (#21).
 */
export function BuilderShell({ page, state, canEdit }: { page: CustomerPageHandle; state: State; canEdit: boolean }) {
  const [selection, setSelection] = useState<Selection>({ tab: 'home' })
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const [addingMedia, setAddingMedia] = useState<'photo' | 'file' | null>(null)
  const rail = builderRail(state.items)
  const firstName = clientFirstName(state.customer.name)

  const item = 'itemId' in selection ? state.items.find(i => i.id === selection.itemId) ?? null
    : 'refId' in selection ? state.items.find(i => i.ref_id === selection.refId) ?? null
    : null
  // A removed item falls back to Home.
  const tab = item ? null : rail.tabs.find(t => 'tab' in selection && t.key === selection.tab) ?? rail.tabs[0]

  const move = (id: string, toIndex: number) => {
    void page.act('reorder', { action: 'reorder', item_ids: moveInTab(state.items, id, toIndex) })
  }
  const add = async (row: AddableRow) => {
    const refId = Object.entries(row.add).find(([k]) => k !== 'action')?.[1]
    if (await page.act(`add-${row.key}`, row.add) && refId) setSelection({ refId })
  }
  // A new Proposal built from pieces (issue #19): made hidden, then opened to fill in.
  const newProposal = async () => {
    const before = new Set(state.items.map(i => i.id))
    const next = await page.act('new-proposal', { action: 'new_proposal' })
    const made = next ? next.items.find(i => i.kind === 'proposal' && !before.has(i.id)) : null
    if (made) setSelection({ itemId: made.id })
  }
  const canBuildProposals = canEdit && state.can_build_proposals !== false

  return (
    <div
      className={`${bodyFont.className} grid grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)_420px] xl:grid-cols-[280px_minmax(0,1fr)_440px] rounded-xl overflow-hidden border border-[#dde2ea] bg-[#eef0f3] text-[#091b37]`}
      data-testid="customer-page-builder"
    >
      <BuilderRail
        rail={rail}
        hiddenTabs={state.hidden_tabs ?? []}
        addable={state.addable}
        selection={item ? { itemId: item.id } : { tab: tab!.key }}
        onSelect={setSelection}
        onMove={move}
        onAdd={add}
        onNewUpdate={() => setEditing('new')}
        onNewProposal={canBuildProposals ? newProposal : null}
        onAddMedia={setAddingMedia}
        canEdit={canEdit}
        busy={page.busy}
        clientName={state.customer.name}
        firstName={firstName}
        link={state.link}
        path={state.path}
        linkEnabled={state.link_enabled}
      />
      <BuilderMiddle
        page={page}
        state={state}
        tab={tab}
        item={item}
        firstName={firstName}
        canEdit={canEdit}
        onSelect={setSelection}
        onMove={move}
        onEditUpdate={setEditing}
        onNewUpdate={() => setEditing('new')}
        onNewProposal={canBuildProposals ? newProposal : null}
      />
      <div className="col-span-2 lg:col-span-1 bg-white border-t lg:border-t-0 lg:border-l border-[#dde2ea] flex flex-col">
        <BuilderPreview path={state.path} version={page.version} firstName={firstName} linkEnabled={state.link_enabled} />
        <FixerPanel page={page} state={state} canEdit={canEdit} onOpen={itemId => setSelection({ itemId })} />
      </div>

      {editing && (
        <UpdateEditor
          pageId={state.id}
          jobId={state.job_id}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (body, photos) => {
            const ok = Boolean(await page.act('update', editing === 'new'
              ? { action: 'add_update', body, photos }
              : { action: 'edit_update', update_id: editing.update!.id, body, photos }))
            if (ok) {
              if (editing === 'new') setSelection({ tab: 'updates' })
              setEditing(null)
            }
            return ok
          }}
          saving={page.busy === 'update'}
          error={page.error}
        />
      )}
      {addingMedia && (
        <MediaPicker
          kind={addingMedia}
          page={page}
          pageId={state.id}
          jobId={state.job_id}
          firstName={firstName}
          onClose={() => setAddingMedia(null)}
          onAdded={() => { setAddingMedia(null); setSelection({ tab: 'documents' }) }}
        />
      )}
      {page.email && (
        <EmailPrompt pageId={state.id} draft={page.email} enabled={state.email_enabled} link={state.link} onDone={() => { page.setEmail(null); void page.load() }} />
      )}
    </div>
  )
}
