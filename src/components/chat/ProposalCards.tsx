'use client'

import { useState } from 'react'
import { Check, TriangleAlert, X } from 'lucide-react'
import type { ChatProposal } from '@/lib/teamChat/types'

const OUTCOME: Record<string, string> = {
  applying: 'Applying…',
  applied: 'Approved',
  declined: 'Declined',
  failed: 'Not applied',
  expired: 'Expired',
}

interface Props {
  chatId: string
  proposals: ChatProposal[]
  onDecided: () => void
}

/** Changes Fixer drafted. Nothing happens until someone taps Approve. */
export function ProposalCards({ chatId, proposals, onDecided }: Props) {
  const [busy, setBusy] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const approvable = proposals.filter(p => p.can_approve)

  async function decide(ids: string[], decision: 'approve' | 'decline') {
    // One at a time, so each card shows its own result.
    for (const id of ids) {
      setBusy(id)
      setErrors(current => ({ ...current, [id]: '' }))
      try {
        const res = await fetch(`/api/team-chat/${chatId}/proposals/${id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          setErrors(current => ({ ...current, [id]: data.error ?? 'Could not save that' }))
        }
      } catch {
        setErrors(current => ({ ...current, [id]: 'No connection. Try again.' }))
      }
    }
    setBusy(null)
    onDecided()
  }

  if (proposals.length === 0) return null

  return (
    <div className="mt-1.5 w-full max-w-[92%] md:max-w-[70%] space-y-1.5">
      {proposals.map(p => (
        <div key={p.id} role="group" aria-label={p.title} className="rounded-xl border border-border bg-white p-3 text-navy-900">
          <p className="text-sm font-semibold break-words">{p.title}</p>
          <ul className="mt-1 space-y-0.5">
            {p.lines.map((line, i) => line.startsWith('⚠ ') ? (
              <li key={i} className="flex gap-1.5 text-xs text-amber-700">
                <TriangleAlert size={13} className="mt-0.5 shrink-0" />{line.slice(2)}
              </li>
            ) : (
              <li key={i} className="whitespace-pre-wrap break-words text-[13px] text-gray-700">{line}</li>
            ))}
          </ul>
          {p.status === 'pending' ? (
            <div className="mt-2 flex items-center gap-2">
              {p.can_approve && (
                <button
                  onClick={() => decide([p.id], 'approve')}
                  disabled={!!busy}
                  className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-4 min-h-[40px] text-sm font-semibold text-white disabled:opacity-50"
                >
                  <Check size={15} /> {busy === p.id ? 'Saving…' : 'Approve'}
                </button>
              )}
              {p.can_decline && (
                <button
                  onClick={() => decide([p.id], 'decline')}
                  disabled={!!busy}
                  className="rounded-lg border border-border px-4 min-h-[40px] text-sm font-semibold text-gray-600 disabled:opacity-50"
                >
                  Decline
                </button>
              )}
              {!p.can_approve && <span className="text-xs text-gray-400">Waiting for approval</span>}
            </div>
          ) : (
            <p className={`mt-2 flex items-center gap-1 text-xs font-semibold ${
              p.status === 'applied' ? 'text-green-700' : p.status === 'failed' ? 'text-red-600' : 'text-gray-500'
            }`}>
              {p.status === 'applied' ? <Check size={13} /> : <X size={13} />}
              {OUTCOME[p.status]}
              {p.decided_by_name && (p.status === 'applied' || p.status === 'declined') ? ` by ${p.decided_by_name}` : ''}
            </p>
          )}
          {(errors[p.id] || p.error) && <p className="mt-1 text-xs text-red-600">{errors[p.id] || p.error}</p>}
        </div>
      ))}
      {approvable.length > 1 && (
        <button
          onClick={() => decide(approvable.map(p => p.id), 'approve')}
          disabled={!!busy}
          className="w-full rounded-lg bg-gold-500 min-h-[40px] text-sm font-semibold text-navy-900 disabled:opacity-50"
        >
          Approve all {approvable.length}
        </button>
      )}
    </div>
  )
}
