import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

// Bulk approve/reject for the time clock manager view — one round trip instead
// of N sequential PATCHes when a manager selects a week's worth of shifts.
export async function POST(request: Request) {
  const auth = await requireAccess('admin', 'manage')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json().catch(() => ({}))
  const ids = Array.isArray(body.ids) ? (body.ids as string[]).filter(Boolean) : []
  const status = body.status === 'rejected' ? 'rejected' : 'approved'

  if (ids.length === 0) return NextResponse.json({ error: 'No entries selected' }, { status: 400 })

  const { data, error } = await admin
    .from('time_entries')
    .update({
      approval_status: status,
      approved_by: user.id,
      approved_at: new Date().toISOString(),
    })
    .in('id', ids)
    .select('id')

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true, updated: data?.length ?? 0 })
}
