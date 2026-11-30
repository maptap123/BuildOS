import { chatMembers, type Admin } from './server'
import { ACTIONS } from './proposals'
import type { ProposalAction } from './types'

/** What the current members share: whether all can see a module, and whether anyone can approve a change. */
export async function chatPermissions(admin: Admin, chatId: string) {
  const members = await chatMembers(admin, chatId)
  const { data, error } = members.length
    ? await admin.from('user_permissions').select('user_id,module,can_view,can_create,can_edit,can_manage')
        .in('user_id', members.map(m => m.id))
    : { data: [], error: null }
  if (error) throw new Error('Lookup failed')
  const rows = data ?? []
  // Admins (can_manage) can do everything.
  const admins = new Set(rows.filter(r => r.module === 'admin' && r.can_manage).map(r => r.user_id))
  const everyone = (module: string) => members.length > 0 && members.every(m =>
    admins.has(m.id) || rows.some(r => r.user_id === m.id && r.module === module && r.can_view))
  const canDraft = (action: ProposalAction) => {
    const { module, flag } = ACTIONS[action]
    // Finding the record to change needs the job list, except for leads.
    const needs = module === 'leads' ? ['leads'] : [module, 'jobs']
    return needs.every(everyone) && members.some(m =>
      admins.has(m.id) || rows.some(r => r.user_id === m.id && r.module === module && r[flag]))
  }
  return { everyone, canDraft }
}
