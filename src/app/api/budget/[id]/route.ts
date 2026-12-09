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
  const allowed = [
    'cost_code', 'category', 'description', 'status', 'phase',
    'original_budget', 'notes',
  ]
  const updates: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) updates[key] = body[key]
  }

  // When original_budget changes, sync revised_budget only if no CO has adjusted it
  if ('original_budget' in updates) {
    const { data: existing } = await admin
      .from('budget_lines')
      .select('original_budget, revised_budget')
      .eq('id', id)
      .single()
    if (existing && existing.original_budget === existing.revised_budget) {
      updates.revised_budget = updates.original_budget
    }
  }

  const { data, error } = await admin
    .from('budget_lines')
    .update(updates as TablesUpdate<'budget_lines'>)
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

  const { error } = await admin.from('budget_lines').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
