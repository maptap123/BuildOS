'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Mic, ChevronRight } from 'lucide-react'
import { meetingDate } from './meetingUi'

interface Row { id: string; title: string | null; held_at: string; summary: string | null }

/** The Meetings that discussed one Job or Lead. Shows nothing to anyone who can't see Meetings. */
export function RecordMeetings({ jobId, leadId }: { jobId?: string; leadId?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null)

  useEffect(() => {
    const query = jobId ? `job_id=${jobId}` : `lead_id=${leadId}`
    fetch(`/api/meetings?${query}`).then(r => r.ok ? r.json() : null).then(setRows).catch(() => setRows(null))
  }, [jobId, leadId])

  if (!rows || rows.length === 0) return null
  return (
    <div className="bg-white rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <Mic size={15} className="text-navy-700" />
        <h2 className="font-display font-semibold text-navy-900 text-sm">Meetings</h2>
      </div>
      {rows.slice(0, 8).map(m => (
        <Link key={m.id} href={`/meetings/${m.id}`} className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-0 hover:bg-gray-50">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-navy-900 truncate">{m.title || 'Meeting'}</p>
            <p className="text-xs text-gray-500">{meetingDate(m.held_at)}</p>
            {m.summary && <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{m.summary}</p>}
          </div>
          <ChevronRight size={15} className="text-gray-400 shrink-0" />
        </Link>
      ))}
    </div>
  )
}
