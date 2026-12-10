import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { hideMoney } from '@/lib/access/access'
import { excludeTrashed } from '@/lib/jobs/trash'
import { jobFieldsFrom } from '@/lib/jobs/fields'
import { ilikeAny } from '@/lib/supabase/search'
import type { TablesInsert } from '@/types/database'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const statusValues = searchParams.getAll('status').filter(Boolean)
  const search = searchParams.get('search') ?? ''
  const tags = searchParams.getAll('tag').map(t => t.trim()).filter(Boolean)
  const managerId = searchParams.get('manager_id')

  const auth = await requireAccess('jobs', 'view')
  if ('error' in auth) return auth.error
  const { access, db: admin } = auth

  // Every job list in the app (sidebar, picker, dashboard, modals) reads this — keep it A→Z
  // Jobs in the trash never show in any list (src/lib/jobs/trash.ts).
  let query = excludeTrashed(admin.from('jobs').select('*').order('name', { ascending: true }))
  if (statusValues.length > 0) {
    query = query.in('status', statusValues)
  } else {
    // Exclude archived jobs from the default list
    query = query.neq('status', 'archived')
  }
  if (tags.length > 0) query = query.overlaps('tags', tags)
  if (managerId) query = query.eq('project_manager_id', managerId)
  const searchFilter = ilikeAny(['name', 'client_name', 'job_number', 'site_address', 'city'], search)
  if (searchFilter) query = query.or(searchFilter)

  const { data: jobs, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(hideMoney(access, 'job', jobs ?? []))
}

export async function POST(request: Request) {
  const auth = await requireAccess('jobs', 'create')
  if ('error' in auth) return auth.error
  const { user, access, db: admin } = auth

  const parsed = jobFieldsFrom(access, await request.json().catch(() => null), 'create')
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  // A number someone else takes between reading and saving is refused by the unique
  // index; take the next one and try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    let jobNumber = parsed.fields.job_number
    if (!jobNumber) {
      const { data, error } = await admin.rpc('next_job_number')
      if (error || !data) return NextResponse.json({ error: error?.message ?? 'No job number' }, { status: 500 })
      jobNumber = data
    }

    const { data: job, error } = await admin
      .from('jobs')
      .insert({ ...parsed.fields, job_number: jobNumber, created_by: user.id, qb_sync_status: 'not_synced' } as TablesInsert<'jobs'>)
      .select()
      .single()

    if (error?.code === '23505' && !parsed.fields.job_number) continue
    if (error?.code === '23505') return NextResponse.json({ error: `Job number ${jobNumber} is already used.` }, { status: 409 })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    // Save the BuildOS job once, then offer project setup. Only the separate,
    // confirmed Projects API path may create a QuickBooks project.
    return NextResponse.json(hideMoney(access, 'job', job), { status: 201 })
  }
  return NextResponse.json({ error: 'Could not pick a job number. Try again.' }, { status: 409 })
}
