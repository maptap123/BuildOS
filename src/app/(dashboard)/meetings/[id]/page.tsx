'use client'

import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, RotateCcw, Trash2, X, Plus, CheckCircle2, Circle, HelpCircle, Lightbulb, CalendarClock, Pencil } from 'lucide-react'
import { STATUS_TEXT, statusClass, meetingDate, cardStyle, type MeetingStatus } from '@/components/meetings/meetingUi'

type Outcome =
  | { kind: 'todo'; task_id: string; title: string; assignee: string | null; job: string | null; due: string | null }
  | { kind: 'answer'; asked_by: string; question: string; answer: string; source: string }
  | { kind: 'open'; asked_by: string; question: string }
  | { kind: 'schedule'; proposal_id: string; title: string }

interface Meeting {
  id: string
  title: string | null
  held_at: string
  status: MeetingStatus
  source: 'recording' | 'audio_upload' | 'text_upload'
  is_backfill: boolean
  transcript: string
  speakers: Record<string, string>
  speaker_labels: string[]
  summary: string | null
  outcomes: Outcome[]
  error: string | null
  chat_message_id: string | null
  audio_deleted_at: string | null
  created_at: string
  creator: { full_name: string } | null
  links: { id: string; job_id: string | null; lead_id: string | null; name: string }[]
  task_status: Record<string, string>
  audio: { segment: number; url: string }[]
  pieces_received: number
  can_delete: boolean
}

const AUDIO_DAYS = 90
const section = 'text-[10px] font-bold tracking-[0.15em] text-[#4d6a9a] uppercase px-1 mb-2 mt-6'

export default function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [title, setTitle] = useState('')
  const [names, setNames] = useState<Record<string, string>>({})
  const [tagging, setTagging] = useState(false)

  const load = useCallback(async () => {
    const response = await fetch(`/api/meetings/${id}`)
    if (response.status === 404 || response.status === 403) { setMissing(true); return }
    if (!response.ok) return
    const data = await response.json() as Meeting
    setMeeting(data)
    setNames(data.speakers)
  }, [id])

  useEffect(() => { load() }, [load])
  const working = meeting && meeting.status !== 'ready' && meeting.status !== 'failed'
  useEffect(() => {
    if (!working) return
    const timer = setInterval(load, 6000)
    return () => clearInterval(timer)
  }, [working, load])

  async function patch(body: Record<string, unknown>) {
    setBusy(true)
    await fetch(`/api/meetings/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    await load()
    setBusy(false)
  }

  async function retry() {
    setBusy(true)
    const response = await fetch(`/api/meetings/${id}/retry`, { method: 'POST' })
    if (!response.ok) alert((await response.json()).error ?? 'Could not retry')
    await load()
    setBusy(false)
  }

  async function remove() {
    if (!confirm('Delete this meeting, its Transcript and audio for good? To-dos it created stay.')) return
    setBusy(true)
    const response = await fetch(`/api/meetings/${id}`, { method: 'DELETE' })
    if (response.ok) router.push('/meetings')
    else { alert((await response.json()).error ?? 'Could not delete'); setBusy(false) }
  }

  if (missing) return <p className="max-w-lg mx-auto text-sm text-[#4d6a9a]">This meeting doesn’t exist, or isn’t yours to see.</p>
  if (!meeting) return <div className="flex justify-center py-12"><Loader2 className="animate-spin text-[#4d6a9a]" /></div>

  const outcomes = meeting.outcomes ?? []
  const todos = outcomes.filter(o => o.kind === 'todo') as Extract<Outcome, { kind: 'todo' }>[]
  const answers = outcomes.filter(o => o.kind === 'answer') as Extract<Outcome, { kind: 'answer' }>[]
  const open = outcomes.filter(o => o.kind === 'open') as Extract<Outcome, { kind: 'open' }>[]
  const schedule = outcomes.filter(o => o.kind === 'schedule') as Extract<Outcome, { kind: 'schedule' }>[]
  const audioUntil = new Date(Date.parse(meeting.held_at) + AUDIO_DAYS * 86_400_000)
  const namesChanged = meeting.speaker_labels.some(l => (names[l] ?? '') !== (meeting.speakers[l] ?? ''))

  return (
    <div className="max-w-2xl mx-auto pb-32">
      <Link href="/meetings" className="inline-flex items-center gap-1 text-sm text-[#4d6a9a] mb-3 px-1">
        <ArrowLeft size={15} /> Meetings
      </Link>

      {/* Title */}
      <div className="px-1 mb-1">
        {editingTitle ? (
          <div className="flex gap-2">
            <input value={title} onChange={e => setTitle(e.target.value)} autoFocus
              className="flex-1 rounded-xl border border-[#e2ddd6] px-3 py-2 font-display text-lg font-bold text-[#1b2b4a]" />
            <button onClick={async () => { await patch({ title }); setEditingTitle(false) }} className="rounded-xl bg-[#1b2b4a] text-white px-4 text-sm font-semibold">Save</button>
          </div>
        ) : (
          <button onClick={() => { setTitle(meeting.title ?? ''); setEditingTitle(true) }} className="flex items-center gap-2 text-left">
            <h1 className="font-display text-2xl font-bold text-[#1b2b4a]">{meeting.title || 'Meeting'}</h1>
            <Pencil size={14} className="text-[#4d6a9a] shrink-0" />
          </button>
        )}
      </div>
      <p className="text-sm text-[#4d6a9a] px-1 flex flex-wrap items-center gap-2">
        {meetingDate(meeting.held_at)}
        {meeting.creator && <span>· {meeting.source === 'recording' ? 'recorded' : 'uploaded'} by {meeting.creator.full_name}</span>}
        {meeting.status !== 'ready' && <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${statusClass(meeting.status)}`}>{STATUS_TEXT[meeting.status]}</span>}
        {meeting.is_backfill && <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-slate-100 text-slate-600">Old, for search only</span>}
      </p>

      {/* Status */}
      {(working || meeting.error) && (
        <div className={`rounded-2xl px-4 py-3 mt-4 text-sm ${meeting.status === 'failed' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}>
          {working && (
            <p className="flex items-center gap-2 font-semibold">
              {meeting.status !== 'recording' && <Loader2 size={15} className="animate-spin" />}
              {meeting.status === 'recording'
                ? `Still recording (${meeting.pieces_received} piece${meeting.pieces_received === 1 ? '' : 's'} saved so far).`
                : meeting.status === 'transcribing' ? 'Turning the audio into text. Usually a few minutes.'
                : 'Fixer is reading it: names, summary, to-dos and questions.'}
            </p>
          )}
          {meeting.error && <p className={working ? 'mt-1' : ''}>{meeting.error}</p>}
          {(meeting.status === 'failed' || (meeting.status === 'ready' && meeting.error && meeting.transcript)) && (
            <button onClick={retry} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#1b2b4a] border border-[#e2ddd6]">
              <RotateCcw size={13} /> Try again
            </button>
          )}
        </div>
      )}

      {/* Summary */}
      {meeting.summary && (
        <>
          <p className={section}>Summary</p>
          <div className="rounded-2xl bg-white p-4 text-sm text-[#1b2b4a] whitespace-pre-wrap leading-relaxed" style={cardStyle}>{meeting.summary}</div>
        </>
      )}

      {/* What Fixer did */}
      {outcomes.length > 0 && (
        <>
          <p className={section}>What Fixer did</p>
          <div className="rounded-2xl bg-white divide-y divide-[#e2ddd6]" style={cardStyle}>
            {todos.map(t => {
              const done = meeting.task_status[t.task_id] === 'done'
              return (
                <div key={t.task_id} className="flex gap-3 px-4 py-3 text-sm">
                  {done ? <CheckCircle2 size={17} className="text-emerald-600 shrink-0 mt-0.5" /> : <Circle size={17} className="text-[#4d6a9a] shrink-0 mt-0.5" />}
                  <div>
                    <p className={`font-semibold text-[#1b2b4a] ${done ? 'line-through opacity-60' : ''}`}>{t.title}</p>
                    <p className="text-xs text-[#4d6a9a]">To-do · {t.assignee ?? 'Unassigned'}{t.job ? ` · ${t.job}` : ''}{t.due ? ` · due ${t.due}` : ''}</p>
                  </div>
                </div>
              )
            })}
            {answers.map((a, i) => (
              <div key={`a${i}`} className="flex gap-3 px-4 py-3 text-sm">
                <Lightbulb size={17} className="text-[#d4a83c] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[#1b2b4a]"><b>{a.asked_by}</b> asked: {a.question}</p>
                  <p className="text-[#1b2b4a] mt-0.5">→ {a.answer}</p>
                  <p className="text-xs text-[#4d6a9a]">From {a.source}</p>
                </div>
              </div>
            ))}
            {open.map((q, i) => (
              <div key={`o${i}`} className="flex gap-3 px-4 py-3 text-sm">
                <HelpCircle size={17} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[#1b2b4a]"><b>{q.asked_by}</b> asked: {q.question}</p>
                  <p className="text-xs text-[#4d6a9a]">Still open: nobody answered and the records don’t say</p>
                </div>
              </div>
            ))}
            {schedule.map(s => (
              <div key={s.proposal_id} className="flex gap-3 px-4 py-3 text-sm">
                <CalendarClock size={17} className="text-[#1b2b4a] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#1b2b4a]">{s.title}</p>
                  <p className="text-xs text-[#4d6a9a]">Schedule change: approve or decline it in the Office chat</p>
                </div>
              </div>
            ))}
          </div>
          {meeting.chat_message_id && (
            <Link href="/chat" className="block text-xs font-semibold text-[#4d6a9a] mt-2 px-1">Posted in the Office chat →</Link>
          )}
        </>
      )}

      {/* Tags */}
      <p className={section}>Jobs and leads discussed</p>
      <div className="flex flex-wrap gap-2 px-1">
        {meeting.links.map(l => (
          <span key={l.id} className="inline-flex items-center gap-1 rounded-full bg-white border border-[#e2ddd6] pl-3 pr-1.5 py-1 text-xs font-semibold text-[#1b2b4a]">
            <Link href={l.job_id ? `/jobs/${l.job_id}` : `/leads/${l.lead_id}`}>{l.name}</Link>
            <button onClick={() => patch({ remove_link: l.id })} disabled={busy} aria-label={`Remove ${l.name}`}><X size={13} className="text-[#4d6a9a]" /></button>
          </span>
        ))}
        <button onClick={() => setTagging(true)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#4d6a9a] px-3 py-1 text-xs font-semibold text-[#4d6a9a]">
          <Plus size={13} /> Add
        </button>
      </div>

      {/* Speakers */}
      {meeting.speaker_labels.length > 0 && (
        <>
          <p className={section}>Who was talking</p>
          <div className="rounded-2xl bg-white p-4 space-y-2" style={cardStyle}>
            {meeting.speaker_labels.map(label => (
              <label key={label} className="flex items-center gap-3 text-sm">
                <span className="w-24 shrink-0 text-xs font-semibold text-[#4d6a9a]">Speaker {label}</span>
                <input
                  value={names[label] ?? ''}
                  onChange={e => setNames(n => ({ ...n, [label]: e.target.value }))}
                  placeholder="Name"
                  className="flex-1 rounded-lg border border-[#e2ddd6] px-2.5 py-1.5"
                />
              </label>
            ))}
            {namesChanged && (
              <button onClick={() => patch({ speakers: names })} disabled={busy} className="w-full rounded-xl bg-[#1b2b4a] text-white py-2 text-sm font-semibold">
                Save names
              </button>
            )}
          </div>
        </>
      )}

      {/* Audio */}
      {meeting.audio.length > 0 && (
        <>
          <p className={section}>Audio</p>
          <div className="rounded-2xl bg-white p-4 space-y-2" style={cardStyle}>
            {meeting.audio.map(a => (
              <div key={a.segment}>
                {meeting.audio.length > 1 && <p className="text-xs text-[#4d6a9a] mb-1">Part {a.segment}</p>}
                <audio controls preload="none" src={a.url} className="w-full" />
              </div>
            ))}
            <p className="text-xs text-[#4d6a9a]">Audio is kept until {audioUntil.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. The Transcript is kept forever.</p>
          </div>
        </>
      )}
      {meeting.audio_deleted_at && <p className="text-xs text-[#4d6a9a] px-1 mt-4">The audio was removed after {AUDIO_DAYS} days. The Transcript is kept.</p>}

      {/* Transcript */}
      {meeting.transcript && (
        <>
          <p className={section}>Transcript</p>
          <div className="rounded-2xl bg-white p-4 text-sm text-[#1b2b4a] whitespace-pre-wrap leading-relaxed" style={cardStyle}>{meeting.transcript}</div>
        </>
      )}

      {meeting.can_delete && (
        <button onClick={remove} disabled={busy} className="mt-8 w-full flex items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white py-3 text-sm font-semibold text-red-600">
          <Trash2 size={15} /> Delete meeting
        </button>
      )}

      {tagging && <TagSheet onClose={() => setTagging(false)} onPick={async (link) => { setTagging(false); await patch({ add_link: link }) }} />}
    </div>
  )
}

function TagSheet({ onClose, onPick }: { onClose: () => void; onPick: (link: { job_id?: string; lead_id?: string }) => void }) {
  const [query, setQuery] = useState('')
  const [jobs, setJobs] = useState<{ id: string; name: string; client_name: string | null }[]>([])
  const [leads, setLeads] = useState<{ id: string; title: string; client_name: string | null }[]>([])

  useEffect(() => {
    fetch('/api/jobs').then(r => r.ok ? r.json() : []).then(setJobs)
    fetch('/api/leads').then(r => r.ok ? r.json() : []).then(setLeads)
  }, [])

  const q = query.trim().toLowerCase()
  const match = (...values: (string | null)[]) => !q || values.some(v => v?.toLowerCase().includes(q))
  const shownJobs = jobs.filter(j => match(j.name, j.client_name)).slice(0, 25)
  const shownLeads = leads.filter(l => match(l.title, l.client_name)).slice(0, 25)

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="w-full md:max-w-md bg-white rounded-t-2xl md:rounded-2xl p-5 pb-8 max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-[#1b2b4a]">Tag a job or lead</h2>
          <button onClick={onClose} aria-label="Close"><X size={20} className="text-[#4d6a9a]" /></button>
        </div>
        <input value={query} onChange={e => setQuery(e.target.value)} autoFocus placeholder="Search by name or client"
          className="w-full rounded-xl border border-[#e2ddd6] px-3 py-2 text-sm mb-3" />
        <div className="overflow-y-auto flex-1">
          {shownJobs.length > 0 && <p className="text-[10px] font-bold tracking-[0.15em] text-[#4d6a9a] uppercase mb-1">Jobs</p>}
          {shownJobs.map(j => (
            <button key={j.id} onClick={() => onPick({ job_id: j.id })} className="w-full text-left px-2 py-2 rounded-lg hover:bg-[#f8f7f4] text-sm">
              <span className="font-semibold text-[#1b2b4a]">{j.name}</span>{j.client_name && <span className="text-[#4d6a9a]"> · {j.client_name}</span>}
            </button>
          ))}
          {shownLeads.length > 0 && <p className="text-[10px] font-bold tracking-[0.15em] text-[#4d6a9a] uppercase mt-3 mb-1">Leads</p>}
          {shownLeads.map(l => (
            <button key={l.id} onClick={() => onPick({ lead_id: l.id })} className="w-full text-left px-2 py-2 rounded-lg hover:bg-[#f8f7f4] text-sm">
              <span className="font-semibold text-[#1b2b4a]">{l.title}</span>{l.client_name && <span className="text-[#4d6a9a]"> · {l.client_name}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
