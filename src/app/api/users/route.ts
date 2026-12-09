import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

export async function GET() {
  const auth = await requireAccess()
  if ('error' in auth) return auth.error
  const { db: admin } = auth
  const { data: users } = await admin
    .from('users')
    .select('id, full_name, email')
    .eq('is_active', true)
    .order('full_name', { ascending: true, nullsFirst: false })
    .order('email', { ascending: true })

  return NextResponse.json(users ?? [])
}
