import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('admin', 'manage')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  const status = body.status ?? 'approved' // 'approved' | 'rejected'

  const { data, error } = await admin
    .from('time_entries')
    .update({
      approval_status: status,
      approved_by: user.id,
      approved_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
