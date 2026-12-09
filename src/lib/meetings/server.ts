/**
 * Meetings: storing audio, getting it transcribed, and keeping the Transcript.
 *
 * Life of a Meeting:
 *   recording    → the phone sends a 30-second piece at a time (meeting_audio_parts)
 *   transcribing → the pieces of each segment are joined into one file and sent off
 *   processing   → the Transcript is in; Fixer's chat worker reads it (./fixerJob)
 *   ready        → done. failed → see error; it can be retried.
 * Nothing here deletes a Meeting. Audio alone is removed after AUDIO_DAYS.
 */
import { createAdminClient } from '@/lib/supabase/admin'
import { appUrl } from '@/lib/appUrl'
import { readTranscript, submitAudio, transcriptionConfigured, type Utterance } from './transcribe'
import type { Json, Tables, TablesUpdate } from '@/types/database'

export type Admin = ReturnType<typeof createAdminClient>
export type MeetingRow = Tables<'meetings'>

export const BUCKET = 'meetings'
export const AUDIO_DAYS = 90
/** A recording with no new piece for this long was cut off; finish it with what arrived. */
const ABANDONED_MS = 2 * 60 * 60_000
/** Ask the service directly when its callback hasn't come. */
const POLL_AFTER_MS = 3 * 60_000
export const NOT_CONFIGURED = 'Transcription isn’t set up yet. The audio is saved and will be transcribed once it is.'

interface SegmentJob { segment: number; id: string | null; status: 'pending' | 'done' | 'error'; error?: string; submitted_at?: string; path?: string }

function check<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error
  return data
}

/** A single row that must exist. */
function one<R extends { data: unknown; error: unknown }>({ data, error }: R): NonNullable<R['data']> {
  if (error) throw error
  if (data === null || data === undefined) throw new Error('Not found')
  return data as NonNullable<R['data']>
}

type JsonValue = NonNullable<Json>

export const extensionFor = (mime: string) =>
  mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac') ? 'm4a'
  : mime.includes('mpeg') || mime.includes('mp3') ? 'mp3'
  : mime.includes('wav') ? 'wav'
  : mime.includes('ogg') ? 'ogg'
  : 'webm'

// ─── The Transcript as text ──────────────────────────────────────────────────

export const speakerKey = (u: Pick<Utterance, 'segment' | 'speaker'>) => `${u.segment}${u.speaker}`

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "Name [mm:ss]: words" per turn; unnamed speakers stay "Speaker 1A". */
export function renderTranscript(utterances: Utterance[], speakers: Record<string, string>) {
  const segments = new Set(utterances.map(u => u.segment)).size
  let lastSegment = 0
  const lines: string[] = []
  for (const u of utterances) {
    if (segments > 1 && u.segment !== lastSegment) {
      if (lastSegment) lines.push('')
      lines.push(`— Part ${u.segment} —`)
      lastSegment = u.segment
    }
    const name = speakers[speakerKey(u)] || `Speaker ${speakerKey(u)}`
    lines.push(`${name} [${clock(u.start_ms)}]: ${u.text}`)
  }
  return lines.join('\n')
}

export function utterancesOf(row: Pick<MeetingRow, 'utterances'>): Utterance[] {
  return Array.isArray(row.utterances) ? row.utterances as unknown as Utterance[] : []
}

export function speakersOf(row: Pick<MeetingRow, 'speakers'>): Record<string, string> {
  const raw = row.speakers
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, string> : {}
}

/** Saves new speaker names and re-renders the Transcript text with them. */
export async function setSpeakers(admin: Admin, meetingId: string, names: Record<string, string>) {
  const row = one(await admin.from('meetings').select('utterances,speakers').eq('id', meetingId).single())
  const speakers = { ...speakersOf(row), ...names }
  for (const [k, v] of Object.entries(speakers)) if (!v.trim()) delete speakers[k]
  const utterances = utterancesOf(row)
  const update: TablesUpdate<'meetings'> = { speakers, updated_at: new Date().toISOString() }
  if (utterances.length) update.transcript = renderTranscript(utterances, speakers)
  check(await admin.from('meetings').update(update).eq('id', meetingId))
  return speakers
}

// ─── Audio ───────────────────────────────────────────────────────────────────

/** Joins a segment's pieces into one file. A recorder's pieces only play back as one stream. */
async function joinSegment(admin: Admin, meetingId: string, segment: number): Promise<string | null> {
  const parts = check(await admin.from('meeting_audio_parts').select('part,path,mime')
    .eq('meeting_id', meetingId).eq('segment', segment).order('part')) ?? []
  if (!parts.length) return null
  // An uploaded file, or a recording cut off after its first piece, is already whole.
  if (parts.length === 1) return parts[0].path
  const buffers: Buffer[] = []
  for (const p of parts) {
    const { data, error } = await admin.storage.from(BUCKET).download(p.path)
    // A missing piece is skipped rather than losing the rest of the meeting.
    if (error || !data) { console.error('[meetings] missing audio piece', p.path); continue }
    buffers.push(Buffer.from(await data.arrayBuffer()))
  }
  if (!buffers.length) return null
  const mime = parts[0].mime
  const path = `${meetingId}/segment-${segment}.${extensionFor(mime)}`
  const { error } = await admin.storage.from(BUCKET).upload(path, Buffer.concat(buffers), { contentType: mime, upsert: true })
  if (error) throw error
  return path
}

async function segmentsOf(admin: Admin, meetingId: string): Promise<number[]> {
  const rows = check(await admin.from('meeting_audio_parts').select('segment').eq('meeting_id', meetingId)) ?? []
  return [...new Set(rows.map(r => r.segment))].sort((a, b) => a - b)
}

/**
 * Recording stopped (or was abandoned): join each segment and send it off.
 * Safe to call twice; only the call that moves the status does the work.
 */
export async function finishRecording(admin: Admin, meetingId: string) {
  const moved = check(await admin.from('meetings')
    .update({ status: 'transcribing', updated_at: new Date().toISOString(), error: null })
    .eq('id', meetingId).eq('status', 'recording').select('id')) ?? []
  if (!moved.length) return
  const segments = await segmentsOf(admin, meetingId)
  if (!segments.length) {
    check(await admin.from('meetings').update({ status: 'failed', error: 'No audio arrived for this recording.' }).eq('id', meetingId))
    return
  }
  const jobs: SegmentJob[] = []
  for (const segment of segments) {
    const path = await joinSegment(admin, meetingId, segment)
    if (path) jobs.push({ segment, id: null, status: 'pending', path })
  }
  check(await admin.from('meetings').update({ transcripts: jobs as unknown as JsonValue }).eq('id', meetingId))
  await startTranscription(admin, meetingId)
}

/** Submits every segment not yet submitted. Without a key, leaves a note and waits. */
export async function startTranscription(admin: Admin, meetingId: string) {
  const row = one(await admin.from('meetings').select('transcripts,status').eq('id', meetingId).single())
  if (row.status !== 'transcribing') return
  if (!transcriptionConfigured()) {
    check(await admin.from('meetings').update({ error: NOT_CONFIGURED }).eq('id', meetingId))
    return
  }
  const jobs = (row.transcripts as unknown as SegmentJob[]) ?? []
  const base = appUrl()
  const callback = base.startsWith('https://') ? `${base}/api/meetings/transcribed?meeting=${meetingId}` : null
  for (const job of jobs) {
    if (job.id || !job.path) continue
    const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(job.path, 60 * 60 * 24)
    if (error || !data) throw error ?? new Error('Could not link the audio')
    job.id = await submitAudio(data.signedUrl, meetingId, callback)
    job.submitted_at = new Date().toISOString()
  }
  check(await admin.from('meetings').update({ transcripts: jobs as unknown as JsonValue, error: null }).eq('id', meetingId))
  if (!callback) await collectTranscripts(admin, meetingId)
}

/**
 * Checks every segment with the service; when all are back, saves the Transcript
 * and hands the Meeting to Fixer.
 */
export async function collectTranscripts(admin: Admin, meetingId: string) {
  const row = one(await admin.from('meetings').select('transcripts,status,speakers').eq('id', meetingId).single())
  if (row.status !== 'transcribing') return
  const jobs = (row.transcripts as unknown as SegmentJob[]) ?? []
  if (!jobs.length || jobs.some(j => !j.id)) return
  const done: Utterance[] = []
  for (const job of jobs) {
    const state = await readTranscript(job.id!)
    if (state.status === 'pending') return
    if (state.status === 'error') {
      job.status = 'error'
      job.error = state.error
      continue
    }
    job.status = 'done'
    done.push(...state.utterances.map(u => ({ ...u, segment: job.segment })))
  }
  const failed = jobs.filter(j => j.status === 'error')
  if (!done.length) {
    check(await admin.from('meetings').update({
      status: 'failed', transcripts: jobs as unknown as JsonValue,
      error: failed.length ? `Transcription failed: ${failed[0].error}` : 'No speech was found in the audio.',
    }).eq('id', meetingId))
    return
  }
  check(await admin.from('meetings').update({
    status: 'processing',
    utterances: done as unknown as JsonValue,
    transcript: renderTranscript(done, speakersOf(row)),
    transcripts: jobs as unknown as JsonValue,
    attempts: 0,
    error: failed.length ? `Part of the audio couldn’t be transcribed: ${failed[0].error}` : null,
    updated_at: new Date().toISOString(),
  }).eq('id', meetingId).eq('status', 'transcribing'))
}

/** Puts a failed Meeting back in line: re-transcribe audio, or re-run Fixer on a Transcript. */
export async function retryMeeting(admin: Admin, meetingId: string) {
  const row = one(await admin.from('meetings').select('status,transcript,transcripts,audio_deleted_at').eq('id', meetingId).single())
  if (row.status !== 'failed' && !(row.status === 'transcribing')) return row.status
  const jobs = ((row.transcripts as unknown as SegmentJob[]) ?? []).filter(j => j.path)
  if (row.transcript.trim()) {
    check(await admin.from('meetings').update({ status: 'processing', attempts: 0, error: null }).eq('id', meetingId))
    return 'processing'
  }
  if (!jobs.length || row.audio_deleted_at) throw new Error('There is no audio left to transcribe.')
  const reset = jobs.map(j => ({ segment: j.segment, path: j.path, id: null, status: 'pending' as const }))
  check(await admin.from('meetings').update({ status: 'transcribing', transcripts: reset as unknown as JsonValue, error: null }).eq('id', meetingId))
  await startTranscription(admin, meetingId)
  return 'transcribing'
}

// ─── Housekeeping, run from the chat worker's polling ────────────────────────

let lastSweep = 0
const SWEEP_EVERY_MS = 60_000

/** Finishes abandoned recordings, chases missing callbacks, and clears old audio. Never throws. */
export async function sweepMeetings(admin: Admin) {
  if (Date.now() - lastSweep < SWEEP_EVERY_MS) return
  lastSweep = Date.now()
  try {
    const abandoned = check(await admin.from('meetings').select('id,last_part_at,created_at')
      .eq('status', 'recording').lt('created_at', new Date(Date.now() - ABANDONED_MS).toISOString()).limit(5)) ?? []
    for (const m of abandoned) {
      if (Date.parse(m.last_part_at ?? m.created_at) < Date.now() - ABANDONED_MS) await finishRecording(admin, m.id)
    }

    const waiting = check(await admin.from('meetings').select('id,transcripts,updated_at')
      .eq('status', 'transcribing').limit(10)) ?? []
    for (const m of waiting) {
      const jobs = (m.transcripts as unknown as SegmentJob[]) ?? []
      if (jobs.some(j => !j.id)) await startTranscription(admin, m.id)
      else if (Date.parse(m.updated_at) < Date.now() - POLL_AFTER_MS) {
        await collectTranscripts(admin, m.id)
        check(await admin.from('meetings').update({ updated_at: new Date().toISOString() }).eq('id', m.id).eq('status', 'transcribing'))
      }
    }

    await purgeOldAudio(admin)
  } catch (err) {
    console.error('[meetings] sweep failed', err)
  }
}

/** Removes audio older than AUDIO_DAYS. The Transcript stays forever. */
async function purgeOldAudio(admin: Admin) {
  const cutoff = new Date(Date.now() - AUDIO_DAYS * 86_400_000).toISOString()
  const old = check(await admin.from('meetings').select('id')
    .is('audio_deleted_at', null).neq('source', 'text_upload').in('status', ['ready', 'failed'])
    .lt('held_at', cutoff).limit(5)) ?? []
  for (const m of old) {
    const { data: files } = await admin.storage.from(BUCKET).list(m.id, { limit: 1000 })
    const paths = (files ?? []).map(f => `${m.id}/${f.name}`)
    const { data: parts } = await admin.from('meeting_audio_parts').select('path').eq('meeting_id', m.id)
    const all = [...new Set([...paths, ...(parts ?? []).map(p => p.path)])]
    for (let i = 0; i < all.length; i += 100) await admin.storage.from(BUCKET).remove(all.slice(i, i + 100))
    check(await admin.from('meetings').update({ audio_deleted_at: new Date().toISOString() }).eq('id', m.id))
  }
}

/** Removes a Meeting's audio files; the caller deletes the row. */
export async function removeMeetingFiles(admin: Admin, meetingId: string) {
  const { data: files } = await admin.storage.from(BUCKET).list(meetingId, { limit: 1000 })
  const { data: parts } = await admin.from('meeting_audio_parts').select('path').eq('meeting_id', meetingId)
  const all = [...new Set([...(files ?? []).map(f => `${meetingId}/${f.name}`), ...(parts ?? []).map(p => p.path)])]
  for (let i = 0; i < all.length; i += 100) await admin.storage.from(BUCKET).remove(all.slice(i, i + 100))
}

/** Signed links to play each segment's audio, while it is kept. */
export async function audioLinks(admin: Admin, row: Pick<MeetingRow, 'id' | 'transcripts' | 'audio_deleted_at'>) {
  if (row.audio_deleted_at) return []
  const jobs = ((row.transcripts as unknown as SegmentJob[]) ?? []).filter(j => j.path)
  const links: { segment: number; url: string }[] = []
  for (const j of jobs) {
    const { data } = await admin.storage.from(BUCKET).createSignedUrl(j.path!, 60 * 60)
    if (data?.signedUrl) links.push({ segment: j.segment, url: data.signedUrl })
  }
  return links
}
