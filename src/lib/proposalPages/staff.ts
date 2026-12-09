import { currentAccess } from '@/lib/access/server'

export interface StaffViewer {
  userId: string
  name: string
}

/** The logged-in team member with lead access, or null for a customer / anonymous visitor. */
export async function getStaffViewer(): Promise<StaffViewer | null> {
  const signed = await currentAccess()
  if (!signed || !signed.access.can('leads', 'view')) return null
  const { data } = await signed.db.from('users').select('full_name, email').eq('id', signed.user.id).single()
  return { userId: signed.user.id, name: data?.full_name || data?.email || 'JDC' }
}
