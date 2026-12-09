import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'

// GET /api/estimates?lead_id=<uuid>
export async function GET(request: Request) {
  const auth = await requireAccess('budget', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { searchParams } = new URL(request.url)
  const leadId = searchParams.get('lead_id')
  if (!leadId) return NextResponse.json({ error: 'lead_id required' }, { status: 400 })

  const { data, error } = await admin
    .from('estimates')
    .select('*')
    .eq('lead_id', leadId)
    .order('version', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

// POST /api/estimates  — create a new estimate for a lead
export async function POST(request: Request) {
  const auth = await requireAccess('budget', 'create')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  const { lead_id, title, job_name, markup_pct = 0, notes } = body
  if (!lead_id) return NextResponse.json({ error: 'lead_id required' }, { status: 400 })

  // Determine next version number for this lead
  const { count } = await admin
    .from('estimates')
    .select('id', { count: 'exact', head: true })
    .eq('lead_id', lead_id)

  const version = (count ?? 0) + 1

  const { data, error } = await admin
    .from('estimates')
    .insert({
      lead_id,
      title:      title?.trim() || `Estimate v${version}`,
      job_name:   job_name?.trim() || '',
      markup_pct: Number(markup_pct) || 0,
      notes:      notes?.trim() || null,
      status:     'draft',
      version,
      created_by: user.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
