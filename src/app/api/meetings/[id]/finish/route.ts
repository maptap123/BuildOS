import { after, NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { BUCKET, finishRecording } from '@/lib/meetings/server'
import { UUID } from '@/lib/teamChat/types'

// Joining an hour of audio pieces happens after the reply.
export const maxDuration = 300

/**
 * Recording stopped, or an uploaded audio file finished uploading: join the
 * pieces and send them to be transcribed. Calling it twice is harmless.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAccess('meetings', 'create')
  if ('error' in auth) return auth.error
  const { db, user } = auth
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
  const { data: meeting } = await db.from('meetings').select('status,source,created_by').eq('id', id).maybeSingle()
  if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
  if (meeting.status !== 'recording') return NextResponse.json({ status: meeting.status })
  if (meeting.created_by !== user.id) return NextResponse.json({ error: 'Only the person who started it can finish it' }, { status: 403 })

  if (meeting.source === 'audio_upload') {
    // The file went straight to storage; record it as the one piece of segment 1.
    const { data: files } = await db.storage.from(BUCKET).list(id, { search: 'upload.' })
    const file = (files ?? []).find(f => f.name.startsWith('upload.'))
    if (!file) return NextResponse.json({ error: 'The upload hasn’t arrived yet' }, { status: 409 })
    const mime = (file.metadata as { mimetype?: string } | null)?.mimetype ?? 'audio/mpeg'
    await db.from('meeting_audio_parts').upsert({
      meeting_id: id, segment: 1, part: 0, path: `${id}/${file.name}`, bytes: Number((file.metadata as { size?: number } | null)?.size ?? 0), mime,
    }, { onConflict: 'meeting_id,segment,part' })
  }

  after(() => finishRecording(db, id).catch(err => console.error('[meetings] finish failed', err)))
  return NextResponse.json({ status: 'transcribing' })
}
