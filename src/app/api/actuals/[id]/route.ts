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
  const { user, db: admin } = auth

  const body = await request.json()
  const allowed = [
    'vendor_name', 'invoice_number', 'description', 'amount', 'status',
    'incurred_date', 'budget_line_id', 'payment_method', 'po_number',
  ]
  const updates: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) updates[key] = body[key]
  }

  // When approving, stamp approved_by and approved_at
  if (updates.status === 'approved') {
    updates.approved_by = user.id
    updates.approved_at = new Date().toISOString()
  }

  const { data, error } = await admin
    .from('actuals')
    .update(updates as TablesUpdate<'actuals'>)
    .eq('id', id)
    .select()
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

  const { error } = await admin.from('actuals').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
