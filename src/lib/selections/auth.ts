import { NextResponse } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { requireAccess } from '@/lib/access/server'
import type { Access } from '@/lib/access/access'

type Action = 'can_view' | 'can_create' | 'can_edit' | 'can_delete'

/**
 * Selections has its own permission module (View / Create / Edit). Edit also covers
 * delete, so can_delete is checked against can_edit's mirrored flag.
 * Returns the user, their Access + service-role client, or the response to send back.
 *
 * A choice's client price is fine for everyone on Selections (crew included), but its
 * builder_cost is JDC's own cost, i.e. margin: use hideMoney(access, 'selection', ...)
 * on anything that leaves the server, and access.seesMoney before letting anyone set it.
 */
export async function requireSelectionsPerm(
  action: Action,
): Promise<{ user: User; admin: SupabaseClient; access: Access } | NextResponse> {
  const auth = await requireAccess('selections', action.slice(4) as 'view' | 'create' | 'edit' | 'delete')
  if ('error' in auth) return auth.error
  return { user: auth.user, admin: auth.db, access: auth.access }
}
