import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getJobClientContact } from '@/lib/jobClientContact'
import { TRASH_DAYS } from '@/lib/jobs/trash'

const VALID_STATUSES = ['lead', 'presale', 'active', 'warranty', 'closed', 'archived'] as const

async function getUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()

  const [{ data: perm }, { data: budgetPerm }] = await Promise.all([
    admin
      .from('user_permissions')
      .select('can_view')
      .eq('user_id', user.id)
      .eq('module', 'jobs')
      .single(),
    admin
      .from('user_permissions')
      .select('can_view')
      .eq('user_id', user.id)
      .eq('module', 'budget')
      .single(),
  ])

  if (!perm?.can_view) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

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

  // Contract value / cost are budget-gated — strip for callers without budget.can_view,
  // matching GET /api/jobs (list). A crew login only has jobs.can_view.
  if (!budgetPerm?.can_view) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { contract_amount: _ca, estimated_cost: _ec, ...rest } = job
    return NextResponse.json(rest)
  }

  return NextResponse.json(job)
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()

  const [{ data: perm }, { data: budgetPerm }] = await Promise.all([
    admin
      .from('user_permissions')
      .select('can_edit')
      .eq('user_id', user.id)
      .eq('module', 'jobs')
      .single(),
    admin
      .from('user_permissions')
      .select('can_edit')
      .eq('user_id', user.id)
      .eq('module', 'budget')
      .single(),
  ])

  if (!perm?.can_edit) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json().catch(() => ({}))

  // Whitelist editable fields — contract_amount/estimated_cost additionally require budget.can_edit
  const allowed = [
    'name', 'description', 'status',
    ...(budgetPerm?.can_edit ? ['contract_amount', 'estimated_cost'] as const : []),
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
    .update(update)
    .eq('id', id)
    .is('deleted_at', null)
    .select('*')
    .single()

  if (error?.code === 'PGRST116') return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (!budgetPerm?.can_edit) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { contract_amount: _ca, estimated_cost: _ec, ...rest } = data
    return NextResponse.json(rest)
  }

  return NextResponse.json(data)
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()

  const { data: perm } = await admin
    .from('user_permissions')
    .select('can_delete')
    .eq('user_id', user.id)
    .eq('module', 'jobs')
    .single()

  if (!perm?.can_delete) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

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
