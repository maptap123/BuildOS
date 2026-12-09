import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'
import type { TablesUpdate } from '@/types/database'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('budget', 'edit')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const body = await request.json()
  const updates: Record<string, unknown> = {}

  const stringFields = ['title', 'description', 'scope_of_work', 'notes']
  for (const field of stringFields) {
    if (field in body) {
      updates[field] = body[field] ? String(body[field]).trim() : null
    }
  }
  if ('vendor_id' in body) updates.vendor_id = body.vendor_id || null
  if ('budget_line_id' in body) updates.budget_line_id = body.budget_line_id || null
  if ('amount' in body) updates.amount = Number(body.amount)
  if ('status' in body) updates.status = body.status
  if ('issued_date' in body) updates.issued_date = body.issued_date || null
  if ('start_date' in body) updates.start_date = body.start_date || null
  if ('completion_date' in body) updates.completion_date = body.completion_date || null

  const { data, error } = await admin
    .from('work_orders')
    .update(updates as TablesUpdate<'work_orders'>)
    .eq('id', id)
    .select('*, vendors(id, name, trade, vendor_type), budget_lines(id, cost_code, description)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('budget', 'delete')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { error } = await admin.from('work_orders').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
