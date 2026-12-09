import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { BUCKET, extensionFor } from '@/lib/meetings/server'
import { UUID } from '@/lib/teamChat/types'
import type { TablesInsert } from '@/types/database'

const MAX_TEXT = 400_000

/** Meetings, newest first. `?job_id=` or `?lead_id=` lists the ones about that record. Office only. */
export async function GET(request: Request) {
  const auth = await requireAccess('meetings', 'view')
  if ('error' in auth) return auth.error
  const { db } = auth
  const search = new URL(request.url).searchParams
  const jobId = search.get('job_id')
  const leadId = search.get('lead_id')

  let query = db.from('meetings')
    .select('id,title,held_at,status,source,is_backfill,summary,error,created_by,created_at,last_part_at,meeting_links(job_id,lead_id)')
    .order('held_at', { ascending: false }).limit(200)
  if (jobId || leadId) {
    const key = jobId ? 'job_id' : 'lead_id'
    const value = (jobId ?? leadId)!
    if (!UUID.test(value)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    const { data: links } = await db.from('meeting_links').select('meeting_id').eq(key, value)
    query = query.in('id', (links ?? []).map(l => l.meeting_id))
  }
  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

/**
 * Starts a Meeting.
 *   { source: 'recording' }                              → record from this phone
 *   { source: 'audio_upload', mime, file_name }          → returns a link to upload the file to
 *   { source: 'text_upload', text }                      → a Transcript from somewhere else
 * Optional: title, held_at (ISO), is_backfill (an old meeting: no to-dos or chat post).
 */
export async function POST(request: Request) {
  const auth = await requireAccess('meetings', 'create')
  if ('error' in auth) return auth.error
  const { db, user } = auth
  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const source = body.source
  if (source !== 'recording' && source !== 'audio_upload' && source !== 'text_upload') {
    return NextResponse.json({ error: 'Unknown source' }, { status: 400 })
  }
  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 120) : null
  const heldAt = typeof body.held_at === 'string' && !Number.isNaN(Date.parse(body.held_at)) ? new Date(body.held_at).toISOString() : new Date().toISOString()
  const isBackfill = source !== 'recording' && body.is_backfill === true

  const row: TablesInsert<'meetings'> = {
    source, title, held_at: heldAt, is_backfill: isBackfill, created_by: user.id,
    status: source === 'text_upload' ? 'processing' : 'recording',
  }
  if (source === 'text_upload') {
    const text = typeof body.text === 'string' ? body.text.replace(/\r\n/g, '\n').trim() : ''
    if (text.length < 20) return NextResponse.json({ error: 'That transcript looks empty' }, { status: 400 })
    if (text.length > MAX_TEXT) return NextResponse.json({ error: 'That transcript is too long (over 400,000 characters)' }, { status: 400 })
    row.transcript = text
  }

  const { data: meeting, error } = await db.from('meetings').insert(row).select('id').single()
  if (error || !meeting) return NextResponse.json({ error: error?.message ?? 'Could not save' }, { status: 500 })

  if (source === 'audio_upload') {
    const mime = typeof body.mime === 'string' && body.mime.startsWith('audio/') ? body.mime : 'audio/mpeg'
    const path = `${meeting.id}/upload.${extensionFor(mime)}`
    const { data: upload, error: linkError } = await db.storage.from(BUCKET).createSignedUploadUrl(path)
    if (linkError || !upload) {
      await db.from('meetings').delete().eq('id', meeting.id)
      return NextResponse.json({ error: 'Could not prepare the upload' }, { status: 500 })
    }
    return NextResponse.json({ id: meeting.id, upload: { path, token: upload.token, mime } })
  }
  return NextResponse.json({ id: meeting.id })
}
