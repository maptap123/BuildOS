'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { RotateCcw, Trash2 } from 'lucide-react'

/** Shown instead of a job's pages while the job is in the trash. */
export function JobTrashedNotice({
  jobId,
  jobName,
  jobNumber,
  daysLeft,
  canRestore,
}: {
  jobId: string
  jobName: string
  jobNumber: string | null
  daysLeft: number
  canRestore: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function restore() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/jobs/${jobId}/trash`, { method: 'POST' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Restore failed')
      }
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Restore failed')
      setBusy(false)
    }
  }

  return (
    <div className="max-w-lg mx-auto mt-6 md:mt-12 bg-white rounded-xl border border-border p-6 text-center">
      <div className="w-12 h-12 mx-auto rounded-full bg-red-50 flex items-center justify-center">
        <Trash2 size={22} className="text-red-600" />
      </div>
      {jobNumber && <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mt-4">{jobNumber}</p>}
      <h1 className="font-display text-xl font-bold text-navy-900">{jobName}</h1>
      <p className="text-sm text-gray-600 mt-2">
        This job is in the trash. {daysLeft > 0
          ? `It will be deleted for good in ${daysLeft === 1 ? '1 day' : `${daysLeft} days`}.`
          : 'It will be deleted for good today.'}
      </p>
      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
      <div className="flex flex-col md:flex-row gap-2 justify-center mt-5">
        {canRestore && (
          <button
            onClick={restore}
            disabled={busy}
            className="flex items-center justify-center gap-2 bg-gold-500 hover:bg-gold-600 text-white text-sm font-semibold px-4 py-2.5 md:py-2 rounded-lg disabled:opacity-50"
          >
            <RotateCcw size={15} />
            {busy ? 'Restoring…' : 'Restore job'}
          </button>
        )}
        {canRestore && (
          <Link
            href="/jobs/trash"
            className="flex items-center justify-center px-4 py-2.5 md:py-2 text-sm font-semibold text-gray-600 border border-border rounded-lg hover:bg-gray-50"
          >
            Open the trash
          </Link>
        )}
        <Link
          href="/jobs"
          className="flex items-center justify-center px-4 py-2.5 md:py-2 text-sm font-semibold text-gray-600 border border-border rounded-lg hover:bg-gray-50"
        >
          Back to jobs
        </Link>
      </div>
    </div>
  )
}
