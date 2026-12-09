import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { hideMoney } from '@/lib/access/access'
import { excludeTrashed } from '@/lib/jobs/trash'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const statusValues = searchParams.getAll('status').filter(Boolean)
  const search = searchParams.get('search')?.trim()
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
  if (search) {
    const escaped = search.replace(/[%_,]/g, '\\$&')
    query = query.or(
      `name.ilike.%${escaped}%,client_name.ilike.%${escaped}%,job_number.ilike.%${escaped}%,site_address.ilike.%${escaped}%,city.ilike.%${escaped}`
    )
  }

  const { data: jobs, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(hideMoney(access, 'job', jobs ?? []))
}

export async function POST(request: Request) {
  const auth = await requireAccess('jobs', 'create')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  // Outside-system identifiers can only be saved by the validated project-setup route.
  for (const key of Object.keys(body)) {
    if (key.startsWith('qb_')) delete body[key]
  }
  const tags = Array.isArray(body.tags)
    ? body.tags.map((tag: unknown) => String(tag).trim()).filter(Boolean)
    : []

  // Auto-generate job_number if not provided
  let jobNumber = body.job_number?.trim() || null
  if (!jobNumber) {
    const { count } = await admin
      .from('jobs')
      .select('id', { count: 'exact', head: true })
    const next = String((count ?? 0) + 1).padStart(3, '0')
    jobNumber = `JDC-${new Date().getFullYear()}-${next}`
  }

  const { data: job, error } = await admin
    .from('jobs')
    .insert({ ...body, job_number: jobNumber, tags, created_by: user.id, qb_sync_status: 'not_synced' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Save the BuildOS job once, then offer project setup. Only the separate,
  // confirmed Projects API path may create a QuickBooks project.
  return NextResponse.json(job, { status: 201 })
}
