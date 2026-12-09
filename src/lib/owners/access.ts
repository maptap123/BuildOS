import { currentAccess } from '@/lib/access/server'

/**
 * Owners View is its own permission module and is deliberately NOT implied by admin —
 * company-wide margin is for the owners, not everyone who can manage users.
 * (access.can('owners', ...) already encodes that.)
 * Returns the signed-in user id, or null (not signed in) / false (no access).
 */
export async function ownersAccess(): Promise<string | null | false> {
  const signed = await currentAccess()
  if (!signed) return null
  return signed.access.can('owners', 'view') ? signed.user.id : false
}
