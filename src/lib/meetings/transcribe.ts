/**
 * Speech to text for Meetings, through AssemblyAI.
 *
 * BuildOS hands AssemblyAI a short-lived link to the audio and gets a callback when
 * it is done, so no request has to stay open for an hour-long meeting. Speaker
 * labels ("A", "B", …) come back per recording segment; Fixer puts names to them.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

const BASE = 'https://api.assemblyai.com/v2'

export interface Utterance {
  segment: number
  speaker: string
  text: string
  start_ms: number
}

export type TranscriptState =
  | { status: 'pending' }
  | { status: 'error'; error: string }
  | { status: 'done'; utterances: Omit<Utterance, 'segment'>[] }

function key() {
  return process.env.ASSEMBLYAI_API_KEY?.trim() || ''
}

export const transcriptionConfigured = () => key().length > 0

/** The secret AssemblyAI sends back with its callback for this meeting. */
export function callbackSecret(meetingId: string) {
  return createHmac('sha256', key() || 'unset').update(`meeting-callback:${meetingId}`).digest('hex')
}

export function callbackSecretMatches(meetingId: string, supplied: string | null) {
  if (!transcriptionConfigured() || !supplied) return false
  const expected = Buffer.from(callbackSecret(meetingId))
  const given = Buffer.from(supplied)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

async function call(path: string, init?: RequestInit) {
  const response = await fetch(BASE + path, {
    ...init,
    headers: { authorization: key(), 'content-type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  })
  const body = await response.json().catch(() => null) as Record<string, unknown> | null
  if (!response.ok) throw new Error(`Transcription service error (${response.status}): ${String(body?.error ?? '').slice(0, 200)}`)
  return body ?? {}
}

/** Starts transcribing one audio file. Returns the service's id for it. */
export async function submitAudio(audioUrl: string, meetingId: string, callbackUrl: string | null): Promise<string> {
  const body: Record<string, unknown> = {
    audio_url: audioUrl,
    speaker_labels: true,
    language_code: 'en_us',
    punctuate: true,
    format_text: true,
  }
  if (callbackUrl) {
    body.webhook_url = callbackUrl
    body.webhook_auth_header_name = 'x-meeting-secret'
    body.webhook_auth_header_value = callbackSecret(meetingId)
  }
  const result = await call('/transcript', { method: 'POST', body: JSON.stringify(body) })
  if (typeof result.id !== 'string') throw new Error('Transcription service gave no id')
  return result.id
}

export async function readTranscript(id: string): Promise<TranscriptState> {
  const result = await call(`/transcript/${encodeURIComponent(id)}`)
  if (result.status === 'error') return { status: 'error', error: String(result.error ?? 'Transcription failed').slice(0, 300) }
  if (result.status !== 'completed') return { status: 'pending' }
  const raw = Array.isArray(result.utterances) ? result.utterances as Record<string, unknown>[] : []
  const utterances = raw.length
    ? raw.map(u => ({ speaker: String(u.speaker ?? '?'), text: String(u.text ?? '').trim(), start_ms: Number(u.start ?? 0) }))
    // No speech split by speaker (a very short or one-voice file): keep the words anyway.
    : (typeof result.text === 'string' && result.text.trim() ? [{ speaker: 'A', text: result.text.trim(), start_ms: 0 }] : [])
  return { status: 'done', utterances: utterances.filter(u => u.text) }
}
