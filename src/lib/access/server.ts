import { NextResponse } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import type { PermissionModule } from '@/types'
import type { Database } from '@/types/database'
import { accessFrom, type Access, type Action, type PermissionRow } from './access'

type Db = SupabaseClient<Database>

/** Every permission row for one person, read once, as an Access. */
export async function loadAccess(db: Db, userId: string): Promise<Access> {
  const { data } = await db
    .from('user_permissions')
    .select('module, can_view, can_create, can_edit, can_delete, can_export, can_manage')
    .eq('user_id', userId)
  return accessFrom(userId, (data ?? []) satisfies PermissionRow[])
}

export interface Signed {
  user: User
  access: Access
  /** Service-role client: bypasses row security, so every read must already be permitted. */
  db: ReturnType<typeof createAdminClient>
}

/**
 * The top of a route: who is signed in, and are they allowed. Returns the person, their
 * Access and a database client, or `{ error }`, a 401/403 response to send back as is.
 *
 *   const auth = await requireAccess('jobs', 'view')
 *   if ('error' in auth) return auth.error
 *
 * With no module, only checks someone is signed in.
 */
export async function requireAccess(module?: PermissionModule, action: Action = 'view'): Promise<Signed | { error: NextResponse }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const db = createAdminClient()
  const access = await loadAccess(db, user.id)
  if (module && !access.can(module, action)) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user, access, db }
}

/** For server pages: the signed-in person and their Access, or null when signed out. */
export async function currentAccess(): Promise<Signed | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const db = createAdminClient()
  return { user, access: await loadAccess(db, user.id), db }
}
