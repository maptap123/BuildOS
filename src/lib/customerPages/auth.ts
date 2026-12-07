import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import type { CustomerPageRow } from './server'

// Office-only: Customer Pages are managed with the leads permission (crew never have it).

export async function officeUser(need: 'can_view' | 'can_edit') {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', need))) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) } as const
  }
  return { admin, user } as const
}

export async function pageById(admin: ReturnType<typeof createAdminClient>, id: string): Promise<CustomerPageRow | null> {
  const { data } = await admin.from('customer_pages').select('*').eq('id', id).maybeSingle()
  return (data as CustomerPageRow | null) ?? null
}
