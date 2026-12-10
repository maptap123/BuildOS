'use client'

import { useState } from 'react'
import { builderRail } from '@/lib/customerPages/builderRail'
import type { Item, State } from '../types'
import type { CustomerPageHandle } from '../useCustomerPage'
import { EmailPrompt, UpdateEditor } from '../parts'
import { bodyFont, clientFirstName } from './brand'
import { BuilderRail, type Selection } from './BuilderRail'
import { BuilderMiddle } from './BuilderMiddle'
import { FixerPanel } from './FixerPanel'

/** The Customer Page builder on a computer: navy rail | selected item | Fixer (look C from #11). */
export function BuilderShell({ page, state, canEdit }: { page: CustomerPageHandle; state: State; canEdit: boolean }) {
  const [selection, setSelection] = useState<Selection>({ tab: 'home' })
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const rail = builderRail(state.items)
  const firstName = clientFirstName(state.customer.name)

  const item = 'itemId' in selection ? state.items.find(i => i.id === selection.itemId) ?? null : null
  // A removed item falls back to Home.
  const tab = item ? null : rail.tabs.find(t => 'tab' in selection && t.key === selection.tab) ?? rail.tabs[0]

  return (
    <div
      className={`${bodyFont.className} grid grid-cols-[240px_minmax(0,1fr)_300px] xl:grid-cols-[280px_minmax(0,1fr)_360px] rounded-xl overflow-hidden border border-[#dde2ea] bg-[#eef0f3] text-[#091b37]`}
      data-testid="customer-page-builder"
    >
      <BuilderRail
        rail={rail}
        selection={item ? selection : { tab: tab!.key }}
        onSelect={setSelection}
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
        onEditUpdate={setEditing}
        onNewUpdate={() => setEditing('new')}
      />
      <FixerPanel />

      {editing && (
        <UpdateEditor
          pageId={state.id}
          jobId={state.job_id}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (body, photos) => {
            const ok = await page.act('update', editing === 'new'
              ? { action: 'add_update', body, photos }
              : { action: 'edit_update', update_id: editing.update!.id, body, photos })
            if (ok) setEditing(null)
            return ok
          }}
          saving={page.busy === 'update'}
          error={page.error}
        />
      )}
      {page.email && (
        <EmailPrompt pageId={state.id} draft={page.email} enabled={state.email_enabled} link={state.link} onDone={() => { page.setEmail(null); void page.load() }} />
      )}
    </div>
  )
}
