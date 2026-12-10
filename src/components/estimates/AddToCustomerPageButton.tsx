'use client'

import { useCallback, useEffect, useState } from 'react'
import { Eye, EyeOff, Loader2, PanelsTopLeft } from 'lucide-react'
import { customerPageSource } from '@/components/customerPage/useCustomerPage'
import type { EmailDraft, State } from '@/components/customerPage/types'
import { EmailPrompt } from '@/components/customerPage/parts'
import { estimateOnPage } from '@/lib/customerPages/estimateShortcut'

/**
 * "Add to Customer Page" in the Estimate builder (issue #20): puts this Estimate on the Lead's
 * Customer Page (shared with its Job), hidden or shown, using the same office actions as the
 * Customer Page tab. Never automatic. Once on the page it shows hidden/shown and flips it.
 */
export function AddToCustomerPageButton({ leadId, estimateId, refreshKey }: { leadId: string; estimateId: string; refreshKey: string }) {
  const [page, setPage] = useState<State | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Showing it to the client offers the same "Email the customer?" draft as the Customer Page tab.
  const [email, setEmail] = useState<EmailDraft | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(customerPageSource({ leadId }))
    if (res.ok) setPage(await res.json())
  }, [leadId])
  useEffect(() => { void load() }, [load, estimateId, refreshKey])

  if (!page) return null
  const where = estimateOnPage(page, estimateId)
  if (where.state === 'unavailable') return null

  async function post(body: Record<string, unknown>): Promise<State> {
    const res = await fetch(`/api/customer-pages/${page!.id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j.error ?? 'That change could not be made')
    if (j.email) setEmail(j.email as EmailDraft)
    return j.state as State
  }

  async function run(steps: (current: State) => Promise<State>) {
    setBusy(true)
    setError(null)
    try {
      setPage(await steps(page!))
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That change could not be made')
      void load()
    } finally {
      setBusy(false)
    }
  }

  const add = (show: boolean) => run(async () => {
    const added = await post({ action: 'add_estimate', estimate_id: estimateId })
    const now = estimateOnPage(added, estimateId)
    return show && now.state === 'hidden' ? post({ action: 'show', item_id: now.itemId }) : added
  })
  const flip = () => 'itemId' in where &&
    run(() => post({ action: where.state === 'shown' ? 'hide' : 'show', item_id: where.itemId }))

  const label = where.state === 'addable' ? 'Add to Customer Page'
    : where.state === 'shown' ? 'Customer Page: shown' : 'Customer Page: hidden'
  const menuItem = 'block w-full text-left text-sm px-3 py-2 hover:bg-gray-50 disabled:opacity-50'

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        disabled={busy}
        title={where.state === 'addable' ? 'Put this estimate on the client’s Customer Page' : 'This estimate is on the client’s Customer Page'}
        className={`flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border transition-colors disabled:opacity-50 ${
          where.state === 'shown' ? 'border-green-200 text-green-700 hover:bg-green-50' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
        }`}
      >
        {busy ? <Loader2 size={14} className="animate-spin" />
          : where.state === 'addable' ? <PanelsTopLeft size={14} />
          : where.state === 'shown' ? <Eye size={14} /> : <EyeOff size={14} />}
        {label}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-60 bg-white border border-border rounded-lg shadow-lg py-1">
          {where.state === 'addable' ? (
            <>
              <button className={menuItem} disabled={busy} onClick={() => add(false)}>Add hidden (client can’t see it yet)</button>
              <button className={menuItem} disabled={busy} onClick={() => add(true)}>Add and show to the client</button>
            </>
          ) : (
            <button className={menuItem} disabled={busy} onClick={flip}>
              {where.state === 'shown' ? 'Hide from the client' : 'Show to the client'}
            </button>
          )}
          <a href={`/leads/${leadId}?tab=customer-page`} className={`${menuItem} text-navy-700`}>Open the Customer Page tab</a>
          {error && <p className="text-xs text-red-600 px-3 py-2">{error}</p>}
        </div>
      )}
      {email && (
        <EmailPrompt pageId={page.id} draft={email} enabled={page.email_enabled} link={page.link} onDone={() => { setEmail(null); void load() }} />
      )}
    </div>
  )
}
