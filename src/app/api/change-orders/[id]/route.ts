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
    'title', 'description', 'status', 'type', 'amount', 'reason',
    'submitted_date', 'approved_date', 'approved_by', 'budget_line_id',
  ]
  const updates: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) updates[key] = body[key]
  }

  // When approving, stamp approved_by with current user if not provided
  if (updates.status === 'approved' && !updates.approved_by) {
    updates.approved_by = user.id
    updates.approved_date = updates.approved_date ?? new Date().toISOString().split('T')[0]
  }

  const { data, error } = await admin
    .from('change_orders')
    .update(updates as TablesUpdate<'change_orders'>)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('budget', 'delete')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { data: existing, error: fetchErr } = await admin
    .from('change_orders')
    .select('status')
    .eq('id', id)
    .single()

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Change order not found' }, { status: 404 })
  }

  if (existing.status !== 'draft' && existing.status !== 'voided') {
    return NextResponse.json(
      { error: 'Only draft or voided change orders can be deleted' },
      { status: 409 }
    )
  }

  const { error } = await admin.from('change_orders').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
