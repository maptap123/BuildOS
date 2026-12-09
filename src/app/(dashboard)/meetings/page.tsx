'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Mic, Square, Upload, ChevronRight, Loader2, X, FileText, AlertTriangle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { usePermissions } from '@/hooks/usePermissions'
import { clockText, useMeetingRecorder } from '@/contexts/MeetingRecorderContext'
import { STATUS_TEXT, statusClass, meetingDate, cardStyle, type MeetingStatus } from '@/components/meetings/meetingUi'

interface MeetingSummary {
  id: string
  title: string | null
  held_at: string
  status: MeetingStatus
  source: string
  is_backfill: boolean
  summary: string | null
  error: string | null
  meeting_links: { job_id: string | null; lead_id: string | null }[]
}

const card = cardStyle

export default function MeetingsPage() {
  const router = useRouter()
  const { allows, loading } = usePermissions()
  const rec = useMeetingRecorder()
  const [meetings, setMeetings] = useState<MeetingSummary[] | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)

  const load = useCallback(async () => {
    const response = await fetch('/api/meetings')
    if (response.ok) setMeetings(await response.json())
  }, [])

  useEffect(() => { load() }, [load])
  // Keep statuses fresh while anything is still being worked on.
  const busy = meetings?.some(m => m.status !== 'ready' && m.status !== 'failed')
  useEffect(() => {
    if (!busy) return
    const timer = setInterval(load, 8000)
    return () => clearInterval(timer)
  }, [busy, load])

  if (!loading && !allows('meetings', 'view')) {
    return <p className="max-w-lg mx-auto text-sm text-[#4d6a9a] px-1">Meetings are for the office team.</p>
  }

  async function stopAndOpen() {
    const id = await rec.stop()
    load()
    if (id) router.push(`/meetings/${id}`)
  }

  return (
    <div className="max-w-2xl mx-auto pb-32">
      <h1 className="font-display text-2xl font-bold text-[#1b2b4a] mb-5 px-1">Meetings</h1>

      {/* Recorder */}
      <div className="rounded-2xl bg-white p-5 mb-4" style={card}>
        {rec.state === 'recording' || rec.state === 'stopping' ? (
          <div className="flex flex-col items-center text-center gap-3">
            <div className="flex items-center gap-2 text-red-600 font-semibold">
              <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" /> Recording
            </div>
            <p className="font-display text-4xl font-bold text-[#1b2b4a] tabular-nums">{clockText(rec.elapsedMs)}</p>
            <p className="text-xs text-[#4d6a9a] max-w-xs">
              You can lock the phone or use other apps. Saved every 30 seconds, so nothing is lost if it gets cut off.
            </p>
            <button
              onClick={stopAndOpen}
              disabled={rec.state === 'stopping'}
              className="mt-1 flex items-center gap-2 rounded-full bg-[#1b2b4a] text-white px-6 py-3 font-semibold disabled:opacity-60"
            >
              {rec.state === 'stopping' ? <Loader2 size={18} className="animate-spin" /> : <Square size={16} />}
              {rec.state === 'stopping' ? 'Saving…' : 'Stop and save'}
            </button>
          </div>
        ) : rec.state === 'interrupted' ? (
          <div className="flex flex-col items-center text-center gap-3">
            <div className="flex items-center gap-2 text-amber-700 font-semibold">
              <AlertTriangle size={18} /> The recording was cut off
            </div>
            <p className="text-sm text-[#4d6a9a] max-w-xs">
              Everything up to {clockText(rec.elapsedMs)} is saved. Continue to keep adding to the same meeting.
            </p>
            <div className="flex gap-2">
              <button onClick={() => rec.resume()} className="flex items-center gap-2 rounded-full bg-red-600 text-white px-5 py-3 font-semibold">
                <Mic size={16} /> Continue recording
              </button>
              <button onClick={stopAndOpen} className="rounded-full border border-[#e2ddd6] px-5 py-3 font-semibold text-[#1b2b4a]">
                Finish
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center gap-3">
            <button
              onClick={() => rec.start()}
              disabled={rec.state === 'starting'}
              className="w-24 h-24 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform disabled:opacity-60"
              aria-label="Record meeting"
            >
              {rec.state === 'starting' ? <Loader2 size={34} className="animate-spin" /> : <Mic size={38} />}
            </button>
            <p className="font-semibold text-[#1b2b4a]">Record meeting</p>
            <p className="text-xs text-[#4d6a9a] max-w-xs">
              Put the phone on the table. Telling a client you’re recording? Do it before you start.
            </p>
          </div>
        )}
        {rec.error && <p className="mt-3 text-center text-sm text-red-600">{rec.error}</p>}
        {rec.waitingPieces > 0 && (
          <p className="mt-3 text-center text-xs text-amber-700">
            {rec.waitingPieces} piece{rec.waitingPieces === 1 ? '' : 's'} of audio saved on this phone, waiting for signal to upload.
          </p>
        )}
      </div>

      <button
        onClick={() => setUploadOpen(true)}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3.5 mb-6 font-semibold text-[#1b2b4a]"
        style={card}
      >
        <Upload size={17} className="text-[#d4a83c]" /> Upload a recording or transcript
      </button>

      {/* List */}
      <p className="text-[10px] font-bold tracking-[0.15em] text-[#4d6a9a] uppercase px-1 mb-2">All meetings</p>
      {meetings === null ? (
        <div className="flex justify-center py-8"><Loader2 className="animate-spin text-[#4d6a9a]" /></div>
      ) : meetings.length === 0 ? (
        <p className="text-sm text-[#4d6a9a] px-1">No meetings yet.</p>
      ) : (
        <div className="rounded-2xl overflow-hidden bg-white" style={card}>
          {meetings.map((m, i) => (
            <Link
              key={m.id}
              href={`/meetings/${m.id}`}
              className={`flex items-center gap-3 px-4 py-3.5 active:bg-[#f0ede8] hover:bg-[#f8f7f4] ${i < meetings.length - 1 ? 'border-b border-[#e2ddd6]' : ''}`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-[#1b2b4a] text-sm truncate">{m.title || 'Meeting'}</p>
                  {m.status !== 'ready' && (
                    <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${statusClass(m.status)}`}>{STATUS_TEXT[m.status]}</span>
                  )}
                  {m.is_backfill && <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-slate-100 text-slate-600">Old, for search</span>}
                </div>
                <p className="text-xs text-[#4d6a9a]">
                  {meetingDate(m.held_at)}
                  {m.meeting_links.length > 0 && ` · ${m.meeting_links.length} job${m.meeting_links.length === 1 ? '' : 's'}/lead${m.meeting_links.length === 1 ? '' : 's'}`}
                </p>
                {m.summary && <p className="text-xs text-[#1b2b4a]/80 mt-1 line-clamp-2">{m.summary}</p>}
              </div>
              <ChevronRight size={16} className="text-[#4d6a9a] shrink-0" />
            </Link>
          ))}
        </div>
      )}

      {uploadOpen && <UploadSheet onClose={() => setUploadOpen(false)} onDone={(id) => router.push(`/meetings/${id}`)} />}
    </div>
  )
}

const TEXT_TYPES = /\.(txt|vtt|srt|md|text)$/i

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Turns caption files into plain lines: drops numbering and timestamps. */
function captionText(raw: string) {
  return raw
    .replace(/^WEBVTT.*$/m, '')
    .split(/\r?\n/)
    .filter(line => !/^\d+$/.test(line.trim()) && !/-->/.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function UploadSheet({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [pasted, setPasted] = useState('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today())
  const [backfill, setBackfill] = useState(false)
  const [touchedBackfill, setTouchedBackfill] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  // An older date usually means an old meeting being filed for the record.
  useEffect(() => {
    if (!touchedBackfill) setBackfill(date < today())
  }, [date, touchedBackfill])

  async function submit() {
    setError(null)
    const isAudio = !!file && (file.type.startsWith('audio/') || file.type.startsWith('video/'))
    const isText = !!file && !isAudio
    if (!file && pasted.trim().length < 20) {
      setError('Choose a file or paste the transcript.')
      return
    }
    if (isText && !TEXT_TYPES.test(file!.name) && file!.type !== 'text/plain') {
      setError('For Word or PDF files, export the transcript as a .txt file first (Otter: Export → TXT).')
      return
    }
    setBusy(true)
    try {
      const heldAt = new Date(`${date}T12:00:00`).toISOString()
      const base = { title: title.trim() || null, held_at: heldAt, is_backfill: backfill }
      if (isAudio) {
        setProgress('Preparing upload…')
        const mime = file!.type.startsWith('video/') ? 'audio/mp4' : file!.type || 'audio/mpeg'
        const response = await fetch('/api/meetings', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...base, source: 'audio_upload', mime, file_name: file!.name }),
        })
        const body = await response.json()
        if (!response.ok) throw new Error(body.error ?? 'Could not start the upload')
        setProgress('Uploading audio… keep this screen open')
        const supabase = createClient()
        const { error: uploadError } = await supabase.storage.from('meetings')
          .uploadToSignedUrl(body.upload.path, body.upload.token, file!, { contentType: body.upload.mime })
        if (uploadError) throw new Error(uploadError.message.includes('size') ? 'That file is too large to upload.' : 'The upload failed. Try again.')
        setProgress('Saving…')
        await fetch(`/api/meetings/${body.id}/finish`, { method: 'POST' })
        onDone(body.id)
      } else {
        const raw = file ? await file.text() : pasted
        const text = file && /\.(vtt|srt)$/i.test(file.name) ? captionText(raw) : raw
        const response = await fetch('/api/meetings', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...base, source: 'text_upload', text }),
        })
        const body = await response.json()
        if (!response.ok) throw new Error(body.error ?? 'Could not save it')
        onDone(body.id)
      }
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40" onClick={busy ? undefined : onClose}>
      <div className="w-full md:max-w-md bg-white rounded-t-2xl md:rounded-2xl p-5 pb-8 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold text-[#1b2b4a]">Upload a meeting</h2>
          {!busy && <button onClick={onClose} aria-label="Close"><X size={20} className="text-[#4d6a9a]" /></button>}
        </div>

        <input
          ref={input} type="file" className="hidden"
          accept="audio/*,video/mp4,.m4a,.mp3,.wav,.webm,.ogg,.txt,.vtt,.srt,.md,text/plain"
          onChange={e => setFile(e.target.files?.[0] ?? null)}
        />
        <button
          onClick={() => input.current?.click()}
          disabled={busy}
          className="w-full rounded-xl border-2 border-dashed border-[#e2ddd6] px-4 py-5 text-center mb-3"
        >
          {file ? (
            <span className="flex items-center justify-center gap-2 text-sm font-semibold text-[#1b2b4a]">
              <FileText size={16} /> {file.name}
            </span>
          ) : (
            <span className="text-sm text-[#4d6a9a]">Choose an audio file (.m4a, .mp3…) or a transcript (.txt)</span>
          )}
        </button>

        {!file && (
          <textarea
            value={pasted} onChange={e => setPasted(e.target.value)} disabled={busy}
            placeholder="…or paste the transcript text here"
            rows={4}
            className="w-full rounded-xl border border-[#e2ddd6] px-3 py-2 text-sm mb-3"
          />
        )}

        <label className="block text-xs font-semibold text-[#4d6a9a] mb-1">When was the meeting?</label>
        <input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} disabled={busy}
          className="w-full rounded-xl border border-[#e2ddd6] px-3 py-2 text-sm mb-3" />

        <label className="block text-xs font-semibold text-[#4d6a9a] mb-1">Name (optional: Fixer will name it)</label>
        <input value={title} onChange={e => setTitle(e.target.value)} disabled={busy} placeholder="e.g. Monday office meeting"
          className="w-full rounded-xl border border-[#e2ddd6] px-3 py-2 text-sm mb-3" />

        <label className="flex items-start gap-3 rounded-xl bg-[#f8f7f4] px-3 py-3 mb-4">
          <input type="checkbox" checked={backfill} disabled={busy}
            onChange={e => { setBackfill(e.target.checked); setTouchedBackfill(true) }} className="mt-0.5 w-4 h-4" />
          <span className="text-sm text-[#1b2b4a]">
            <b>Old meeting: just save it for search.</b>
            <span className="block text-xs text-[#4d6a9a]">Fixer won’t make to-dos, answer questions or post in chat for it.</span>
          </span>
        </label>

        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
        <button
          onClick={submit} disabled={busy}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1b2b4a] text-white py-3 font-semibold disabled:opacity-60"
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          {busy ? progress || 'Saving…' : 'Save meeting'}
        </button>
      </div>
    </div>
  )
}
