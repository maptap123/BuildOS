import type { SupabaseClient } from '@supabase/supabase-js'
import { purgeDate, trashDaysLeft } from './trash'

export interface TrashedJob {
  id: string
  job_number: string | null
  name: string
  client_name: string | null
  status: string
  deleted_at: string
  deleted_by_name: string | null
  purge_on: string
  days_left: number
}

/** True when the user may see and act on the job trash (jobs.can_delete). */
export async function canManageJobTrash(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await admin
    .from('user_permissions')
    .select('can_delete')
    .eq('user_id', userId)
    .eq('module', 'jobs')
    .maybeSingle()
  return !!data?.can_delete
}

/** Every job in the trash, most recently deleted first. */
export async function listTrashedJobs(admin: SupabaseClient): Promise<TrashedJob[]> {
  const { data, error } = await admin
    .from('jobs')
    .select('id, job_number, name, client_name, status, deleted_at, deleted_by')
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false })
  if (error) throw new Error(error.message)

  const rows = data ?? []
  const deleterIds = [...new Set(rows.map(r => r.deleted_by).filter(Boolean))] as string[]
  const names = new Map<string, string>()
  if (deleterIds.length) {
    const { data: users } = await admin.from('users').select('id, full_name').in('id', deleterIds)
    for (const u of users ?? []) names.set(u.id, u.full_name)
  }

  return rows.map(r => ({
    id: r.id,
    job_number: r.job_number,
    name: r.name,
    client_name: r.client_name,
    status: r.status,
    deleted_at: r.deleted_at,
    deleted_by_name: r.deleted_by ? names.get(r.deleted_by) ?? null : null,
    purge_on: purgeDate(r.deleted_at).toISOString(),
    days_left: trashDaysLeft(r.deleted_at),
  }))
}
