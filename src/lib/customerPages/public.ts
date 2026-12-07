import { createAdminClient } from '@/lib/supabase/admin'
import { customerView } from './view'
import { loadCustomerPage, pageByToken } from './server'

// A Customer Page as the Homeowner may see it, by its link. Null when the link is
// unknown or turned off.
export async function publicCustomerPage(token: string) {
  const admin = createAdminClient()
  const page = await pageByToken(admin, token)
  if (!page || !page.link_enabled) return null
  const loaded = await loadCustomerPage(admin, page)
  return { admin, page, loaded, view: customerView(loaded.data) }
}
