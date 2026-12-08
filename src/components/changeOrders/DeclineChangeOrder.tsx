'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

/** "No thanks" for a Change Order: tells the office in their chat. Nothing else changes. */
export function DeclineChangeOrder({ url }: { url: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function decline() {
    if (!window.confirm('Decline this change? We’ll let JDC know, and they’ll be in touch.')) return
    setBusy(true)
    setError('')
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'decline' }),
    }).catch(() => null)
    if (!res?.ok) {
      const data = await res?.json().catch(() => ({}))
      setError(data?.error ?? 'Something went wrong. Please call us instead.')
      setBusy(false)
      return
    }
    router.refresh()
  }

  return (
    <div className="text-center">
      <button onClick={decline} disabled={busy} className="text-sm text-gray-500 underline hover:text-gray-800 disabled:opacity-50">
        I don’t want this change
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
