import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { collectTranscripts } from '@/lib/meetings/server'
import { callbackSecretMatches } from '@/lib/meetings/transcribe'
import { UUID } from '@/lib/teamChat/types'

export const maxDuration = 60

/** The transcription service calls this when a segment is done. Signed per meeting. */
export async function POST(request: Request) {
  const meetingId = new URL(request.url).searchParams.get('meeting') ?? ''
  if (!UUID.test(meetingId) || !callbackSecretMatches(meetingId, request.headers.get('x-meeting-secret'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    await collectTranscripts(createAdminClient(), meetingId)
  } catch (err) {
    // The sweep asks again later, so a failure here loses nothing.
    console.error('[meetings] transcript callback failed', err)
  }
  return NextResponse.json({ ok: true })
}
