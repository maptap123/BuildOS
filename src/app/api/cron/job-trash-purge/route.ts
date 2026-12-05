import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hardDeleteJob, purgeCutoff, TRASH_DAYS } from '@/lib/jobs/trash'

export const maxDuration = 60

// Daily (see vercel.json): jobs that have sat in the trash for TRASH_DAYS are
// deleted for good through the same hard delete as "Delete forever".
// Vercel signs cron requests with `Authorization: Bearer $CRON_SECRET`. This one
// destroys data, so unlike the read-mostly crons it refuses to run without it.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createAdminClient()
  const cutoff = purgeCutoff()
  const { data: due, error } = await admin
    .from('jobs')
    .select('id')
    .not('deleted_at', 'is', null)
    .lt('deleted_at', cutoff)
    .order('deleted_at', { ascending: true })
    .limit(50)
  if (error) {
    console.error('[job-trash-purge] list failed', error.message)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const purged: { id: string; job_number: string | null; name: string | null }[] = []
  const failed: { id: string; error: string }[] = []
  for (const { id } of due ?? []) {
    const result = await hardDeleteJob(admin, id, null)
    if (result.ok) purged.push(result.job)
    else failed.push({ id, error: result.error })
  }

  console.log(`[job-trash-purge] trashed over ${TRASH_DAYS} days before ${cutoff}: purged ${purged.length}, failed ${failed.length}`, { purged, failed })
  return NextResponse.json({ cutoff, purged, failed }, { status: failed.length ? 500 : 200 })
}
