'use client'

import { useCallback, useEffect, useState } from 'react'
import type { EmailDraft, State } from './types'

/** Where the office reads a Customer Page: a Lead's own, or a Job's (its Lead's page when it has one). */
export interface CustomerPageOwner { leadId?: string; jobId?: string }

export const customerPageSource = ({ leadId, jobId }: CustomerPageOwner) =>
  jobId ? `/api/jobs/${jobId}/customer-page` : `/api/leads/${leadId}/customer-page`

/** The office's view of one Customer Page and the changes it can make (POST /api/customer-pages/[id]). */
export function useCustomerPage(owner: CustomerPageOwner) {
  const source = customerPageSource(owner)
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [email, setEmail] = useState<EmailDraft | null>(null)
  // Goes up after every change, so the builder's live preview reloads.
  const [version, setVersion] = useState(0)

  const load = useCallback(async () => {
    const res = await fetch(source)
    const j = await res.json().catch(() => ({}))
    if (!res.ok) return setError(j.error ?? 'Could not load the Customer Page')
    setState(j)
  }, [source])
  useEffect(() => { void load() }, [load])

  /** Makes one change; the page's new state when it worked, else false. */
  async function act(key: string, body: Record<string, unknown>, confirmText?: string): Promise<State | false> {
    if (!state) return false
    if (confirmText && !window.confirm(confirmText)) return false
    setBusy(key)
    setError(null)
    try {
      const res = await fetch(`/api/customer-pages/${state.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'That change could not be made')
      setState(j.state)
      setVersion(v => v + 1)
      if (j.email) setEmail(j.email)
      return j.state as State
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That change could not be made')
      return false
    } finally {
      setBusy(null)
    }
  }

  return { state, error, setError, busy, email, setEmail, load, act, version }
}

export type CustomerPageHandle = ReturnType<typeof useCustomerPage>
