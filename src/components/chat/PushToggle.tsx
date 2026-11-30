'use client'

import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { enablePush, getPushState, type PushState } from '@/lib/teamChat/pushClient'

/** Shown above the chat list until this device has notifications on. */
export function PushToggle() {
  const [state, setState] = useState<PushState>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { getPushState().then(setState) }, [])

  async function turnOn() {
    setBusy(true)
    setError('')
    try {
      setState(await enablePush())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (state === 'loading' || state === 'on' || state === 'unavailable') return null

  return (
    <div className="m-3 rounded-xl border border-gold-500/40 bg-gold-50 p-3 text-sm text-navy-900">
      {state === 'off' && (
        <button onClick={turnOn} disabled={busy} className="flex w-full items-center gap-2 text-left font-semibold min-h-[32px] disabled:opacity-60">
          <BellRing size={16} /> {busy ? 'Turning on…' : 'Turn on notifications on this device'}
        </button>
      )}
      {state === 'needs-install' && (
        <p>To get notified on iPhone: tap <strong>Share</strong> in Safari, then <strong>Add to Home Screen</strong>. Open BuildOS from that icon and turn notifications on here.</p>
      )}
      {state === 'blocked' && <p>Notifications are blocked for BuildOS. Allow them in your phone or browser settings, then reopen this page.</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}
