'use client'
/**
 * The meeting recorder. It lives above every page so moving around BuildOS never
 * stops it, and Android keeps a page's microphone running with the screen off.
 *
 * The recorder hands over a piece every 30 seconds; each piece goes into the phone's
 * outbox first (./lib/meetings/outbox) and is then sent. If the recording is cut off
 * (call, crash, battery), what was saved is kept, and "Continue" adds a new part to
 * the same Meeting instead of starting another.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Mic, Square } from 'lucide-react'
import { flushOutbox, queueFinish, savePiece } from '@/lib/meetings/outbox'

const SLICE_MS = 30_000
const ACTIVE_KEY = 'buildos-active-meeting'

type State = 'idle' | 'starting' | 'recording' | 'interrupted' | 'stopping'

interface Active {
  meetingId: string
  segment: number
  /** Milliseconds recorded in earlier parts of this Meeting. */
  earlierMs: number
}

interface Recorder {
  state: State
  meetingId: string | null
  elapsedMs: number
  waitingPieces: number
  error: string | null
  start: () => Promise<string | null>
  resume: () => Promise<void>
  stop: () => Promise<string | null>
}

const Ctx = createContext<Recorder | null>(null)

function readActive(): Active | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY)
    return raw ? JSON.parse(raw) as Active : null
  } catch {
    return null
  }
}

function writeActive(active: Active | null) {
  if (active) localStorage.setItem(ACTIVE_KEY, JSON.stringify(active))
  else localStorage.removeItem(ACTIVE_KEY)
}

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const type of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(type)) return type
  }
  return ''
}

export function MeetingRecorderProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>('idle')
  const [active, setActive] = useState<Active | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [waitingPieces, setWaiting] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const part = useRef(0)
  const stopping = useRef<(() => void) | null>(null)

  const flush = useCallback(async () => {
    try {
      const { left } = await flushOutbox()
      setWaiting(left)
    } catch {
      // IndexedDB unavailable (private mode): nothing to flush.
    }
  }, [])

  // On opening BuildOS: send anything left from before, and notice a cut-off recording.
  useEffect(() => {
    const saved = readActive()
    if (saved) {
      setActive(saved)
      setState('interrupted')
    }
    flush()
    const timer = setInterval(flush, 20_000)
    window.addEventListener('online', flush)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', flush)
    }
  }, [flush])

  useEffect(() => {
    if (state !== 'recording') return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [state])

  const release = useCallback(() => {
    stream.current?.getTracks().forEach(t => t.stop())
    stream.current = null
    recorder.current = null
  }, [])

  const record = useCallback(async (meetingId: string, segment: number, earlierMs: number) => {
    const media = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    })
    const mime = pickMime()
    const rec = new MediaRecorder(media, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 })
    stream.current = media
    recorder.current = rec
    part.current = 0
    const next: Active = { meetingId, segment, earlierMs }
    setActive(next)
    writeActive(next)

    rec.ondataavailable = async (event) => {
      if (!event.data || event.data.size === 0) return
      const piece = { meetingId, segment, part: part.current++, mime: rec.mimeType || mime || 'audio/webm', blob: event.data }
      try {
        await savePiece(piece)
      } catch {
        // No phone storage: send it straight away instead.
        await fetch(`/api/meetings/${meetingId}/parts?segment=${segment}&part=${piece.part}`, {
          method: 'POST', body: piece.blob, headers: { 'content-type': piece.mime },
        }).catch(() => setError('A piece of audio couldn’t be saved. Keep BuildOS open with signal.'))
      }
      flush()
    }
    rec.onstop = () => {
      release()
      stopping.current?.()
    }
    rec.onerror = () => setError('The recorder stopped unexpectedly. What was recorded is saved.')
    // The microphone taken away (a phone call, another app): keep what we have.
    media.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (recorder.current === rec && rec.state !== 'inactive') {
        rec.stop()
        setState('interrupted')
      }
    })
    rec.start(SLICE_MS)
    setStartedAt(Date.now())
    setState('recording')
  }, [flush, release])

  const start = useCallback(async () => {
    if (state === 'recording' || state === 'starting') return active?.meetingId ?? null
    setError(null)
    setState('starting')
    try {
      const response = await fetch('/api/meetings', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source: 'recording' }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error ?? 'Could not start')
      await record(body.id, 1, 0)
      return body.id as string
    } catch (err) {
      setState('idle')
      setError((err as Error).name === 'NotAllowedError'
        ? 'BuildOS needs microphone permission. Allow it in Chrome’s site settings and try again.'
        : (err as Error).message)
      return null
    }
  }, [state, active, record])

  const resume = useCallback(async () => {
    if (!active || state === 'recording') return
    setError(null)
    setState('starting')
    try {
      await record(active.meetingId, active.segment + 1, active.earlierMs)
    } catch (err) {
      setState('interrupted')
      setError((err as Error).message)
    }
  }, [active, state, record])

  const stop = useCallback(async () => {
    if (!active) return null
    const meetingId = active.meetingId
    setState('stopping')
    const rec = recorder.current
    if (rec && rec.state !== 'inactive') {
      // The last piece arrives just before onstop.
      await new Promise<void>(resolve => {
        stopping.current = resolve
        rec.stop()
      })
      stopping.current = null
    } else {
      release()
    }
    await queueFinish(meetingId).catch(() => {})
    writeActive(null)
    setActive(null)
    setStartedAt(null)
    setState('idle')
    await flush()
    return meetingId
  }, [active, release, flush])

  // Keep the running time across interruptions.
  useEffect(() => {
    if (state !== 'interrupted' || !active || !startedAt) return
    const next = { ...active, earlierMs: active.earlierMs + (Date.now() - startedAt) }
    setStartedAt(null)
    setActive(next)
    writeActive(next)
  }, [state, active, startedAt])

  const elapsedMs = (active?.earlierMs ?? 0) + (state === 'recording' && startedAt ? Math.max(0, now - startedAt) : 0)

  return (
    <Ctx.Provider value={{ state, meetingId: active?.meetingId ?? null, elapsedMs, waitingPieces, error, start, resume, stop }}>
      {children}
    </Ctx.Provider>
  )
}

export function useMeetingRecorder() {
  const value = useContext(Ctx)
  if (!value) throw new Error('useMeetingRecorder must be inside MeetingRecorderProvider')
  return value
}

export const clockText = (ms: number) => {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** A thin bar on every page while a meeting is being recorded or was cut off. */
export function RecordingBar() {
  const { state, meetingId, elapsedMs, stop, resume } = useMeetingRecorder()
  const pathname = usePathname()
  if (!meetingId || pathname.startsWith('/meetings')) return null
  const live = state === 'recording'
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 z-40 flex items-center gap-3 rounded-full bg-[#1b2b4a] text-white pl-4 pr-1.5 py-1.5 shadow-lg">
      <Link href="/meetings" className="flex items-center gap-2 text-sm font-semibold">
        <span className={`w-2.5 h-2.5 rounded-full ${live ? 'bg-red-500 animate-pulse' : 'bg-amber-400'}`} />
        {live ? `Recording ${clockText(elapsedMs)}` : state === 'stopping' ? 'Saving…' : 'Recording paused'}
      </Link>
      {live ? (
        <button onClick={() => stop()} className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">
          <Square size={12} /> Stop
        </button>
      ) : state === 'interrupted' ? (
        <button onClick={() => resume()} className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold">
          <Mic size={12} /> Continue
        </button>
      ) : null}
    </div>
  )
}
