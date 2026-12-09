import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const jobId = searchParams.get('job_id')

  const auth = await requireAccess('schedule', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth
  const supabase = await createClient()

  let query = supabase.from('schedule_items').select('*').order('sort_order').order('start_date')
  if (jobId) query = query.eq('job_id', jobId)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const includePredecessors = searchParams.get('include_predecessors') === 'true'
  const includeAssignments = searchParams.get('include_assignments') === 'true'
  if ((!includePredecessors && !includeAssignments) || !jobId) {
    return NextResponse.json(data ?? [])
  }

  const [predResult, assignResult] = await Promise.all([
    includePredecessors
      ? admin
          .from('schedule_item_predecessors')
          .select('id, item_id, predecessor_id, type, lag_days')
          .eq('job_id', jobId)
      : Promise.resolve({ data: [], error: null }),
    includeAssignments
      ? admin
          .from('schedule_assignments')
          .select('id, schedule_item_id, contact_name, status, needs_attention, phone')
          .eq('job_id', jobId)
          .neq('status', 'cancelled')
      : Promise.resolve({ data: [], error: null }),
  ])

  if (predResult.error) return NextResponse.json({ error: predResult.error.message }, { status: 500 })
  if (assignResult.error) return NextResponse.json({ error: assignResult.error.message }, { status: 500 })

  return NextResponse.json({
    items: data ?? [],
    predecessors: predResult.data ?? [],
    assignments: assignResult.data ?? [],
  })
}

export async function POST(request: Request) {
  const auth = await requireAccess('schedule', 'create')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  const {
    job_id, title, description, status = 'not_started',
    type = 'phase',
    start_date, end_date, all_day = true,
    assigned_user_id, predecessor_id, sort_order = 0,
    percent_complete = 0, trade, color, cost_code,
  } = body
  if (!job_id || !title || !start_date || !end_date) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const { data, error } = await admin
    .from('schedule_items')
    .insert({
      job_id, title, description: description ?? null, status,
      type: type === 'milestone' ? 'milestone' : 'phase',
      start_date, end_date, all_day,
      assigned_user_id: assigned_user_id ?? null,
      predecessor_id: predecessor_id ?? null,
      sort_order, percent_complete, trade: trade ?? null,
      cost_code: cost_code ?? null,
      color: color ?? null, created_by: user.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
