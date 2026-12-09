import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { audioLinks, removeMeetingFiles, setSpeakers, speakerKey, utterancesOf, speakersOf } from '@/lib/meetings/server'
import { UUID } from '@/lib/teamChat/types'

type Ctx = { params: Promise<{ id: string }> }

const notFound = () => NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

/** One Meeting: its Transcript, speakers, tags, what Fixer did, and audio while it is kept. */
export async function GET(_request: Request, { params }: Ctx) {
  const auth = await requireAccess('meetings', 'view')
  if ('error' in auth) return auth.error
  const { db, access } = auth
  const { id } = await params
  if (!UUID.test(id)) return notFound()

  const { data: meeting } = await db.from('meetings')
    .select('id,title,held_at,status,source,is_backfill,utterances,transcript,speakers,summary,outcomes,error,chat_message_id,transcripts,audio_deleted_at,created_at,last_part_at,creator:created_by(full_name)')
    .eq('id', id).maybeSingle()
  if (!meeting) return notFound()

  const [{ data: links }, audio, { data: parts }] = await Promise.all([
    db.from('meeting_links').select('id,job_id,lead_id,jobs(name),leads(title)').eq('meeting_id', id),
    audioLinks(db, meeting),
    db.from('meeting_audio_parts').select('segment,part').eq('meeting_id', id),
  ])
  const outcomes = Array.isArray(meeting.outcomes) ? meeting.outcomes as Record<string, unknown>[] : []
  const taskIds = outcomes.filter(o => o.kind === 'todo').map(o => String(o.task_id))
  const { data: tasks } = taskIds.length ? await db.from('tasks').select('id,status').in('id', taskIds) : { data: [] }
  const labels = [...new Set(utterancesOf(meeting).map(speakerKey))]

  return NextResponse.json({
    ...meeting,
    transcripts: undefined,
    speaker_labels: labels,
    speakers: speakersOf(meeting),
    links: (links ?? []).map(l => ({
      id: l.id, job_id: l.job_id, lead_id: l.lead_id,
      name: (l.jobs as unknown as { name: string } | null)?.name ?? (l.leads as unknown as { title: string } | null)?.title ?? 'Unknown',
    })),
    task_status: Object.fromEntries((tasks ?? []).map(t => [t.id, t.status])),
    audio,
    pieces_received: parts?.length ?? 0,
    can_delete: access.can('meetings', 'delete'),
  })
}

/**
 * Corrections: { title?, held_at?, speakers?: { "1A": "Lisa Cox" }, add_link?: { job_id | lead_id }, remove_link?: id }
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await requireAccess('meetings', 'edit')
  if ('error' in auth) return auth.error
  const { db } = auth
  const { id } = await params
  if (!UUID.test(id)) return notFound()
  const body = await request.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { data: meeting } = await db.from('meetings').select('id').eq('id', id).maybeSingle()
  if (!meeting) return notFound()

  const update: { title?: string | null; held_at?: string; updated_at?: string } = {}
  if (typeof body.title === 'string') update.title = body.title.trim().slice(0, 120) || null
  if (typeof body.held_at === 'string' && !Number.isNaN(Date.parse(body.held_at))) update.held_at = new Date(body.held_at).toISOString()
  if (Object.keys(update).length) {
    update.updated_at = new Date().toISOString()
    const { error } = await db.from('meetings').update(update).eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (body.speakers && typeof body.speakers === 'object' && !Array.isArray(body.speakers)) {
    const names: Record<string, string> = {}
    for (const [label, name] of Object.entries(body.speakers as Record<string, unknown>)) {
      if (/^\d{1,3}[A-Z]{1,2}$/.test(label) && typeof name === 'string') names[label] = name.trim().slice(0, 80)
    }
    await setSpeakers(db, id, names)
  }

  const add = body.add_link as Record<string, unknown> | undefined
  if (add && typeof add === 'object') {
    const jobId = typeof add.job_id === 'string' && UUID.test(add.job_id) ? add.job_id : null
    const leadId = !jobId && typeof add.lead_id === 'string' && UUID.test(add.lead_id) ? add.lead_id : null
    if (!jobId && !leadId) return NextResponse.json({ error: 'Pick a job or lead' }, { status: 400 })
    const { error } = await db.from('meeting_links').insert({ meeting_id: id, job_id: jobId, lead_id: leadId })
    if (error && error.code !== '23505') return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (typeof body.remove_link === 'string' && UUID.test(body.remove_link)) {
    await db.from('meeting_links').delete().eq('id', body.remove_link).eq('meeting_id', id)
  }
  return NextResponse.json({ saved: true })
}

/** Deleting a Meeting is for August alone (meetings.can_delete, never implied by office). */
export async function DELETE(_request: Request, { params }: Ctx) {
  const auth = await requireAccess('meetings', 'delete')
  if ('error' in auth) return auth.error
  const { db } = auth
  const { id } = await params
  if (!UUID.test(id)) return notFound()
  await removeMeetingFiles(db, id)
  const { error } = await db.from('meetings').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ deleted: true })
}
