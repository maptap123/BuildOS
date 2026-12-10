'use client'

import { ExternalLink, Loader2 } from 'lucide-react'
import { useCustomerPage, type CustomerPageOwner } from './useCustomerPage'
import { BuilderShell } from './builder/BuilderShell'
import { CopyCustomerLinkButton } from './CopyCustomerLinkButton'
import type { State } from './types'

/**
 * The Customer Page tab on a Lead or a Job (office team only; the API refuses Crew).
 * On a computer: the builder. On a phone: a preview of exactly what the Client sees and the
 * link, with no editing (spec #9).
 */
export function CustomerPageTab({ canEdit, ...owner }: CustomerPageOwner & { canEdit: boolean }) {
  const page = useCustomerPage(owner)
  const { state } = page

  if (!state) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-4 text-sm text-gray-500" data-testid="customer-page-tab">
        {page.error ?? <span className="inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading Customer Page…</span>}
      </div>
    )
  }

  return (
    <div data-testid="customer-page-tab">
      <div className="md:hidden"><PhonePreview state={state} /></div>
      <div className="hidden md:block"><BuilderShell page={page} state={state} canEdit={canEdit} /></div>
    </div>
  )
}

function PhonePreview({ state }: { state: State }) {
  return (
    <div className="space-y-3" data-testid="customer-page-phone">
      {state.link_enabled ? (
        <div className="grid grid-cols-2 gap-2">
          <CopyCustomerLinkButton
            link={state.link}
            label="Copy link"
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#091b37] text-white text-sm font-semibold py-2.5 disabled:opacity-60"
          />
          <a href={state.path} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 py-2.5">
            <ExternalLink size={14} /> Open
          </a>
        </div>
      ) : (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">The link is turned off. The Client can’t open the page.</p>
      )}
      <p className="text-xs text-gray-500">This is what the Client sees. Make changes from a computer.</p>
      <iframe
        src={state.path}
        title="The Client's Customer Page"
        className="w-full h-[70vh] rounded-xl border border-gray-200 bg-white"
      />
    </div>
  )
}
