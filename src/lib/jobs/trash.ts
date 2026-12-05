import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Job trash.
 *
 * Deleting a Job sets jobs.deleted_at (and deleted_by). Nothing else changes, so
 * a restore puts everything back exactly. After TRASH_DAYS the purge cron
 * (/api/cron/job-trash-purge) removes it for good with hardDeleteJob().
 *
 * Logged-in (RLS) reads already skip trashed jobs (jobs_select policy). Service
 * role reads bypass RLS, so every service-role job list/lookup goes through
 * excludeTrashed() or checks deleted_at itself.
 */
export const TRASH_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** Adds `deleted_at is null` to a jobs query (service-role reads bypass RLS). */
export function excludeTrashed<Q extends { is(column: string, value: null): Q }>(query: Q): Q {
  return query.is('deleted_at', null)
}

/** When a job in the trash is (or was) deleted for good. */
export function purgeDate(deletedAt: string | Date): Date {
  return new Date(new Date(deletedAt).getTime() + TRASH_DAYS * DAY_MS)
}

/** Whole days left before the purge, never below 0. */
export function trashDaysLeft(deletedAt: string | Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((purgeDate(deletedAt).getTime() - now.getTime()) / DAY_MS))
}

/** ISO cutoff: jobs trashed before this are due for the purge. */
export function purgeCutoff(now: Date = new Date()): string {
  return new Date(now.getTime() - TRASH_DAYS * DAY_MS).toISOString()
}

/** True when the job exists and is in the trash. */
export async function isJobTrashed(admin: SupabaseClient, jobId: string): Promise<boolean> {
  const { data } = await admin.from('jobs').select('deleted_at').eq('id', jobId).maybeSingle()
  return !!data?.deleted_at
}

export type HardDeleteResult =
  | { ok: true; job: { id: string; job_number: string | null; name: string | null } }
  | { ok: false; status: number; error: string }

/**
 * Permanently deletes a job: its logs, time entries, tasks, schedule and budget go
 * with it (FK cascades); its Lead stays, keeping the shared estimates and proposal
 * pages, and the DB empties leads.converted_job_id. Only call this for a job that
 * is already in the trash.
 */
export async function hardDeleteJob(
  admin: SupabaseClient,
  jobId: string,
  actorId: string | null,
): Promise<HardDeleteResult> {
  const { data: job } = await admin
    .from('jobs')
    .select('id, job_number, name, lead_id, deleted_at, deleted_by')
    .eq('id', jobId)
    .maybeSingle()
  if (!job) return { ok: false, status: 404, error: 'Not found' }
  if (!job.deleted_at) return { ok: false, status: 409, error: 'Move the job to the trash first.' }

  const { error } = await admin.from('jobs').delete().eq('id', jobId)
  if (error) {
    if (error.code === '23503') {
      return { ok: false, status: 409, error: 'Cannot delete: job has related records that block it.' }
    }
    return { ok: false, status: 500, error: error.message }
  }

  // lead_activities.created_by is required: the cron has no actor, so credit the
  // person who put the job in the trash.
  const noteBy = actorId ?? job.deleted_by
  if (job.lead_id && noteBy) {
    await admin.from('lead_activities').insert({
      lead_id: job.lead_id,
      note: `Job ${job.job_number} (${job.name}) was deleted for good. This lead's estimates and proposals are kept here.`,
      created_by: noteBy,
    })
  }

  return { ok: true, job: { id: job.id, job_number: job.job_number, name: job.name } }
}
