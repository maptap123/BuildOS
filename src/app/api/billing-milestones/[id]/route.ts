import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'
import type { TablesUpdate } from '@/types/database'

// ─── PATCH ─────────────────────────────────────────────────────────────────

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAccess('budget', 'edit')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { id } = await params
  const body = await request.json()

  const allowed = [
    'title', 'description', 'amount', 'status',
    'due_date', 'invoiced_date', 'paid_date',
    'invoice_number', 'notes', 'sort_order',
  ]
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of allowed) {
    if (key in body) {
      const val = body[key]
      if (key === 'amount') {
        updates[key] = Number(val)
      } else if (key === 'sort_order') {
        updates[key] = Number(val)
      } else if (key === 'title' || key === 'description' || key === 'invoice_number' || key === 'notes') {
        updates[key] = val ? String(val).trim() : null
      } else {
        updates[key] = val || null
      }
    }
  }

  const { data, error } = await admin
    .from('billing_milestones')
    .update(updates as TablesUpdate<'billing_milestones'>)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Milestone not found' }, { status: 404 })
  return NextResponse.json(data)
}

// ─── DELETE ────────────────────────────────────────────────────────────────

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAccess('budget', 'delete')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { id } = await params

  const { error } = await admin.from('billing_milestones').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
