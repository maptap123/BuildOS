import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import type { TablesUpdate } from '@/types/database'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('schedule', 'edit')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const body = await request.json()
  const allowed = ['title', 'description', 'status', 'type', 'start_date', 'end_date', 'all_day', 'sort_order', 'assigned_user_id', 'predecessor_id', 'percent_complete', 'trade', 'color', 'cost_code']
  const updates: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) updates[key] = body[key]
  }

  const { data, error } = await admin
    .from('schedule_items')
    .update(updates as TablesUpdate<'schedule_items'>)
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
  const auth = await requireAccess('schedule', 'delete')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { error } = await admin
    .from('schedule_items')
    .delete()
    .eq('id', id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
