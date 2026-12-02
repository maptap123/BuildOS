import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'

export interface StaffViewer {
  userId: string
  name: string
}

/** The logged-in team member with lead access, or null for a customer / anonymous visitor. */
export async function getStaffViewer(): Promise<StaffViewer | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_view'))) return null
  const { data } = await admin.from('users').select('full_name, email').eq('id', user.id).single()
  return { userId: user.id, name: data?.full_name || data?.email || 'JDC' }
}
