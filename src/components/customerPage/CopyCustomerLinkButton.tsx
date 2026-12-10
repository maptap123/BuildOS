'use client'

import { useState } from 'react'
import { Check, Link2, Loader2 } from 'lucide-react'
import { customerPageSource, type CustomerPageOwner } from './useCustomerPage'

/**
 * Copies the Client's Customer Page link. Given the link it copies it straight away; given only the
 * Lead or Job it looks the link up on click (opening the page for the first time if it has none yet).
 */
export function CopyCustomerLinkButton({ link, className, label = 'Copy customer link', ...owner }: CustomerPageOwner & {
  link?: string
  className?: string
  label?: string
}) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'copied' | 'failed'>('idle')

  async function lookUp(): Promise<string> {
    const res = await fetch(customerPageSource(owner))
    const j = await res.json().catch(() => ({}))
    if (!res.ok || !j.link) throw new Error(j.error ?? 'No link')
    if (!j.link_enabled) throw new Error('The link is turned off')
    return j.link as string
  }

  async function copy() {
    setStatus('busy')
    try {
      if (link) await navigator.clipboard.writeText(link)
      else if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
        // Safari only lets a click copy text that arrives later when it is handed over as a promise.
        const blob = lookUp().then(text => new Blob([text], { type: 'text/plain' }))
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      } else await navigator.clipboard.writeText(await lookUp())
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
    setTimeout(() => setStatus('idle'), 1800)
  }

  return (
    <button
      type="button"
      onClick={copy}
      disabled={status === 'busy'}
      data-testid="copy-customer-link"
      className={className ?? 'flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 border border-border rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-60'}
    >
      {status === 'busy' ? <Loader2 size={13} className="animate-spin" /> : status === 'copied' ? <Check size={13} /> : <Link2 size={13} />}
      {status === 'copied' ? 'Copied' : status === 'failed' ? 'Couldn’t copy' : label}
    </button>
  )
}
