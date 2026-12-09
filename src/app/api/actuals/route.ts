import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const jobId = searchParams.get('job_id')
  const budgetLineId = searchParams.get('budget_line_id')

  const auth = await requireAccess('budget', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  let query = admin.from('actuals').select('*').order('incurred_date', { ascending: false })
  if (jobId) query = query.eq('job_id', jobId)
  if (budgetLineId) query = query.eq('budget_line_id', budgetLineId)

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
    job_id, budget_line_id, vendor_name, invoice_number,
    description, amount, status = 'pending', incurred_date,
  } = body

  if (!job_id || !description || !amount || !incurred_date) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const { data, error } = await admin
    .from('actuals')
    .insert({
      job_id,
      budget_line_id: budget_line_id ?? null,
      vendor_name: vendor_name ?? null,
      invoice_number: invoice_number ?? null,
      description,
      amount,
      status,
      incurred_date,
      created_by: user.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
