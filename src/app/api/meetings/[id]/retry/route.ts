import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { retryMeeting } from '@/lib/meetings/server'
import { UUID } from '@/lib/teamChat/types'

export const maxDuration = 60

/** Tries a stuck or failed Meeting again: transcription if there is no Transcript, else Fixer's reading. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAccess('meetings', 'edit')
  if ('error' in auth) return auth.error
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
  try {
    return NextResponse.json({ status: await retryMeeting(auth.db, id) })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 })
  }
}
