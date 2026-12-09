import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { hideMoney } from '@/lib/access/access'
import { getJobClientContact } from '@/lib/jobClientContact'
import { TRASH_DAYS } from '@/lib/jobs/trash'
import type { TablesUpdate } from '@/types/database'

const VALID_STATUSES = ['lead', 'presale', 'active', 'warranty', 'closed', 'archived'] as const

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('jobs', 'view')
  if ('error' in auth) return auth.error
  const { access, db: admin } = auth

  const { data: job, error } = await admin
    .from('jobs')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !job) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (job.deleted_at) {
    return NextResponse.json({ error: 'This job is in the trash', trashed: true }, { status: 404 })
  }

  // Same authentication/jobs-view boundary as job details; expose no budget data.
  if (new URL(_req.url).searchParams.get('contact') === '1') {
    return NextResponse.json(await getJobClientContact(id), {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  }

  // Contract value / cost are money — hidden from anyone who doesn't see money,
  // matching GET /api/jobs (list). A crew login only has jobs.can_view.
  return NextResponse.json(hideMoney(access, 'job', job))
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('jobs', 'edit')
  if ('error' in auth) return auth.error
  const { access, db: admin } = auth

  const body = await req.json().catch(() => ({}))

  // Whitelist editable fields — contract_amount/estimated_cost additionally require budget.can_edit
  const allowed = [
    'name', 'description', 'status',
    ...(access.can('budget', 'edit') ? ['contract_amount', 'estimated_cost'] as const : []),
    'tags',
    'site_address', 'city', 'state', 'postal_code',
    'start_date', 'target_completion_date', 'actual_completion_date',
    'client_name', 'client_email', 'client_phone',
    'project_manager_id', 'superintendent_id',
    'warranty_start_date', 'warranty_end_date', 'closeout_checklist',
  ] as const

  const update: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) update[key] = body[key]
  }

  if (update.status && !VALID_STATUSES.includes(update.status as typeof VALID_STATUSES[number])) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'No valid fields provided' }, { status: 400 })
  }

  // A job in the trash can't be edited (restore it first).
  const { data, error } = await admin
    .from('jobs')
    .update(update as TablesUpdate<'jobs'>)
    .eq('id', id)
    .is('deleted_at', null)
    .select('*')
    .single()

  if (error?.code === 'PGRST116') return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(hideMoney(access, 'job', data))
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('jobs', 'delete')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  // Deleting a job is deliberate and only done from the job. It goes to the trash:
  // only deleted_at/deleted_by change, so a restore puts everything back. The purge
  // cron deletes it for good after TRASH_DAYS (src/lib/jobs/trash.ts).
  const { data: job } = await admin
    .from('jobs')
    .select('job_number, name, lead_id, deleted_at')
    .eq('id', id)
    .maybeSingle()
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (job.deleted_at) return new NextResponse(null, { status: 204 })

  const { error } = await admin
    .from('jobs')
    .update({ deleted_at: new Date().toISOString(), deleted_by: user.id })
    .eq('id', id)
    .is('deleted_at', null)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (job.lead_id) {
    await admin.from('lead_activities').insert({
      lead_id: job.lead_id,
      note: `Job ${job.job_number} (${job.name}) was moved to the trash. It can be restored for ${TRASH_DAYS} days.`,
      created_by: user.id,
    })
  }

  return new NextResponse(null, { status: 204 })
}
