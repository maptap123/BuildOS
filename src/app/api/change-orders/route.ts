import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'
import { CHANGE_ORDER_LIST_COLUMNS } from '@/lib/changeOrders/columns'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const jobId = searchParams.get('job_id')

  const auth = await requireAccess('budget', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  let query = admin
    .from('change_orders')
    .select(`${CHANGE_ORDER_LIST_COLUMNS}, approved_by_user:approved_by(full_name)`)
    .order('co_number')

  if (jobId) query = query.eq('job_id', jobId)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: Request) {
  const auth = await requireAccess('budget', 'create')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  const {
    job_id, title, description, status = 'draft', type = 'additive',
    amount = 0, reason, submitted_date, budget_line_id,
  } = body

  if (!job_id || !title) {
    return NextResponse.json({ error: 'Missing required fields: job_id, title' }, { status: 400 })
  }

  // Auto-generate CO number: CO-001, CO-002, etc.
  const { data: existing } = await admin
    .from('change_orders')
    .select('co_number')
    .eq('job_id', job_id)
    .order('co_number', { ascending: false })
    .limit(1)

  const lastNum = existing?.[0]?.co_number
    ? parseInt(existing[0].co_number.replace('CO-', ''), 10)
    : 0
  const co_number = `CO-${String(lastNum + 1).padStart(3, '0')}`

  const { data, error } = await admin
    .from('change_orders')
    .insert({
      job_id, co_number, title,
      description: description ?? null,
      status, type,
      amount: Number(amount),
      reason: reason ?? null,
      submitted_date: submitted_date ?? null,
      budget_line_id: budget_line_id ?? null,
      created_by: user.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
