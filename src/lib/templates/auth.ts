import type { NextResponse } from 'next/server'
import type { createAdminClient } from '@/lib/supabase/admin'
import { requireAccess } from '@/lib/access/server'

/**
 * Templates have no module of their own: viewing needs `jobs.can_view`, changing them needs
 * `jobs.can_edit` (office passes both). Returns either the caller or a ready-to-return error response.
 */
export async function authorizeTemplates(
  action: 'view' | 'edit',
): Promise<{ userId: string; admin: ReturnType<typeof createAdminClient> } | { error: NextResponse }> {
  const auth = await requireAccess('jobs', action)
  if ('error' in auth) return auth
  return { userId: auth.user.id, admin: auth.db }
}
