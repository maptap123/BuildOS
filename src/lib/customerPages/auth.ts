import type { createAdminClient } from '@/lib/supabase/admin'
import { requireAccess } from '@/lib/access/server'
import type { CustomerPageRow } from './server'

// Office-only: Customer Pages are managed with the leads permission (crew never have it).

export async function officeUser(need: 'can_view' | 'can_edit') {
  const auth = await requireAccess('leads', need === 'can_view' ? 'view' : 'edit')
  if ('error' in auth) return { error: auth.error } as const
  return { admin: auth.db, user: auth.user, access: auth.access } as const
}

export async function pageById(admin: ReturnType<typeof createAdminClient>, id: string): Promise<CustomerPageRow | null> {
  const { data } = await admin.from('customer_pages').select('*').eq('id', id).maybeSingle()
  return (data as CustomerPageRow | null) ?? null
}
