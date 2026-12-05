import { NextResponse } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'

type Action = 'can_view' | 'can_create' | 'can_edit' | 'can_delete'

/**
 * Selections has its own permission module (View / Create / Edit). Edit also covers
 * delete, so can_delete is checked against can_edit's mirrored flag.
 * Returns the user + service-role client, or the response to send back.
 */
export async function requireSelectionsPerm(
  action: Action,
): Promise<{ user: User; admin: SupabaseClient } | NextResponse> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'selections', action))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return { user, admin }
}

/**
 * A choice's client price is fine for everyone on Selections (crew included), but its
 * builder_cost is JDC's own cost, i.e. margin. Only Budget viewers and admins get it,
 * and only they may set it.
 */
export function canSeeSelectionCost(admin: SupabaseClient, userId: string): Promise<boolean> {
  return hasModulePermOrAdmin(admin as Parameters<typeof hasModulePermOrAdmin>[0], userId, 'budget', 'can_view')
}

/** Blanks builder_cost on a choice row (or on every choice of a selection). */
export function hideChoiceCost<T>(row: T): T {
  if (!row || typeof row !== 'object') return row
  const r = { ...(row as Record<string, unknown>) }
  if ('builder_cost' in r) r.builder_cost = null
  if (Array.isArray(r.choices)) r.choices = r.choices.map(hideChoiceCost)
  return r as T
}
