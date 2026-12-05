'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, RotateCcw, Trash2 } from 'lucide-react'
import type { TrashedJob } from '@/lib/jobs/trashList'

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function daysLeftLabel(days: number) {
  if (days <= 0) return 'Deleting today'
  return days === 1 ? '1 day left' : `${days} days left`
}

export function JobTrashClient({ initialJobs }: { initialJobs: TrashedJob[] }) {
  const router = useRouter()
  const [jobs, setJobs] = useState(initialJobs)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function act(job: TrashedJob, action: 'restore' | 'purge') {
    setBusyId(job.id)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`/api/jobs/${job.id}/trash`, { method: action === 'restore' ? 'POST' : 'DELETE' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? (action === 'restore' ? 'Restore failed' : 'Delete failed'))
      }
      setJobs(prev => prev.filter(j => j.id !== job.id))
      setNotice(action === 'restore' ? `${job.name} is back in your jobs.` : `${job.name} was deleted for good.`)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusyId(null)
      setConfirmId(null)
    }
  }

  function renderActions(job: TrashedJob, wide = false) {
    const busy = busyId === job.id
    if (confirmId === job.id) {
      return (
        <div className={wide ? 'flex items-center justify-end gap-2' : 'space-y-2'}>
          <p className="text-xs font-medium text-red-700">Delete for good? This can’t be undone.</p>
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => setConfirmId(null)}
              disabled={busy}
              className="flex-1 md:flex-none px-3 py-2 md:py-1.5 text-sm md:text-xs font-semibold text-gray-600 border border-border rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              onClick={() => act(job, 'purge')}
              disabled={busy}
              className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-2 md:py-1.5 text-sm md:text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50"
            >
              <Trash2 size={13} />
              {busy ? 'Deleting…' : 'Delete forever'}
            </button>
          </div>
        </div>
      )
    }
    return (
      <div className="flex gap-2 justify-end">
        <button
          onClick={() => act(job, 'restore')}
          disabled={busy}
          className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-2 md:py-1.5 text-sm md:text-xs font-semibold text-navy-700 border border-border rounded-lg hover:bg-gray-50 disabled:opacity-50"
        >
          <RotateCcw size={13} />
          {busy ? 'Restoring…' : 'Restore'}
        </button>
        <button
          onClick={() => setConfirmId(job.id)}
          disabled={busy}
          className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-2 md:py-1.5 text-sm md:text-xs font-semibold text-red-600 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-50"
        >
          <Trash2 size={13} />
          Delete forever
        </button>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto pb-32 md:pb-0">
      <Link
        href="/jobs"
        className="inline-flex items-center gap-1 text-sm font-semibold text-navy-600 active:text-navy-900 mb-3"
      >
        <ChevronLeft size={16} />
        Jobs
      </Link>
      <h1 className="font-display text-2xl font-bold text-navy-900">Trash</h1>
      <p className="text-sm text-gray-500 mt-1 mb-5">
        Deleted jobs stay here for 30 days. Restore one to bring it back with everything on it. After 30 days it’s deleted for good.
      </p>

      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</div>}

      {jobs.length === 0 ? (
        <div className="bg-white rounded-xl border border-border px-4 py-10 text-center text-sm text-gray-500">
          The trash is empty.
        </div>
      ) : (
        <>
          {/* Mobile: one card per job */}
          <div className="md:hidden space-y-3">
            {jobs.map(job => (
              <div key={job.id} className="bg-white rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">{job.job_number}</p>
                    <p className="font-semibold text-navy-900 truncate">{job.name}</p>
                    {job.client_name && <p className="text-xs text-gray-500 truncate">{job.client_name}</p>}
                  </div>
                  <span className={`shrink-0 text-xs font-semibold rounded-full px-2 py-1 ${job.days_left <= 3 ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                    {daysLeftLabel(job.days_left)}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Deleted {fmtDate(job.deleted_at)}{job.deleted_by_name ? ` by ${job.deleted_by_name}` : ''}
                </p>
                <div className="mt-3">
                  {renderActions(job)}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden md:block bg-white rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th className="text-left font-semibold px-4 py-2">Job</th>
                  <th className="text-left font-semibold px-4 py-2">Deleted by</th>
                  <th className="text-left font-semibold px-4 py-2">Deleted</th>
                  <th className="text-left font-semibold px-4 py-2">Days left</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {jobs.map(job => (
                  <tr key={job.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{job.name}</p>
                      <p className="text-xs text-gray-400">{job.job_number}{job.client_name ? ` · ${job.client_name}` : ''}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{job.deleted_by_name ?? '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{fmtDate(job.deleted_at)}</td>
                    <td className={`px-4 py-3 font-medium ${job.days_left <= 3 ? 'text-red-700' : 'text-gray-700'}`}>
                      {daysLeftLabel(job.days_left)}
                    </td>
                    <td className="px-4 py-3">{renderActions(job, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
