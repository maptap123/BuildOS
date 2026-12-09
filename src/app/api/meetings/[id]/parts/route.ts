import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { BUCKET, extensionFor } from '@/lib/meetings/server'
import { UUID } from '@/lib/teamChat/types'

const MAX_BYTES = 4 * 1024 * 1024

/**
 * One 30-second piece of a recording: POST the audio bytes to
 * ?segment=<n>&part=<n>. Sending the same piece twice is harmless, so the phone
 * simply retries until it hears back.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAccess('meetings', 'create')
  if ('error' in auth) return auth.error
  const { db, user } = auth
  const { id } = await params
  const search = new URL(request.url).searchParams
  const segment = Number(search.get('segment'))
  const part = Number(search.get('part'))
  if (!UUID.test(id) || !Number.isInteger(segment) || segment < 1 || segment > 999 || !Number.isInteger(part) || part < 0 || part > 100_000) {
    return NextResponse.json({ error: 'Invalid piece' }, { status: 400 })
  }

  const { data: meeting } = await db.from('meetings').select('status,created_by').eq('id', id).maybeSingle()
  if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
  if (meeting.created_by !== user.id) return NextResponse.json({ error: 'Only the person recording can add to it' }, { status: 403 })
  if (meeting.status !== 'recording') {
    // Already finished: a late duplicate of a piece that made it is fine to drop.
    const { data: have } = await db.from('meeting_audio_parts').select('part').eq('meeting_id', id).eq('segment', segment).eq('part', part).maybeSingle()
    if (have) return NextResponse.json({ saved: true })
    return NextResponse.json({ error: 'This recording was already finished' }, { status: 409 })
  }

  const bytes = Buffer.from(await request.arrayBuffer())
  if (!bytes.length) return NextResponse.json({ saved: true, empty: true })
  if (bytes.length > MAX_BYTES) return NextResponse.json({ error: 'Piece too large' }, { status: 413 })
  const mime = (request.headers.get('content-type') || 'audio/webm').split(';')[0].trim()
  if (!mime.startsWith('audio/')) return NextResponse.json({ error: 'Not audio' }, { status: 400 })

  const path = `${id}/parts/s${segment}-p${String(part).padStart(5, '0')}.${extensionFor(mime)}`
  const { error: uploadError } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: true })
  if (uploadError) return NextResponse.json({ error: 'Could not store the audio' }, { status: 503 })

  const { error } = await db.from('meeting_audio_parts')
    .upsert({ meeting_id: id, segment, part, path, bytes: bytes.length, mime }, { onConflict: 'meeting_id,segment,part' })
  if (error) return NextResponse.json({ error: 'Could not record the piece' }, { status: 503 })
  await db.from('meetings').update({ last_part_at: new Date().toISOString() }).eq('id', id)
  return NextResponse.json({ saved: true })
}
