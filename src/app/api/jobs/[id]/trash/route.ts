import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hardDeleteJob } from '@/lib/jobs/trash'
import { canManageJobTrash } from '@/lib/jobs/trashList'

async function guard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { res: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const
  const admin = createAdminClient()
  if (!(await canManageJobTrash(admin, user.id))) {
    return { res: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) } as const
  }
  return { user, admin } as const
}

// POST /api/jobs/[id]/trash — restore a job from the trash.
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const g = await guard()
  if ('res' in g) return g.res
  const { admin, user } = g

  const { data: job, error } = await admin
    .from('jobs')
    .update({ deleted_at: null, deleted_by: null })
    .eq('id', id)
    .not('deleted_at', 'is', null)
    .select('id, job_number, name, lead_id')
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!job) return NextResponse.json({ error: 'That job is not in the trash.' }, { status: 404 })

  if (job.lead_id) {
    await admin.from('lead_activities').insert({
      lead_id: job.lead_id,
      note: `Job ${job.job_number} (${job.name}) was restored from the trash.`,
      created_by: user.id,
    })
  }

  return NextResponse.json({ id: job.id })
}

// DELETE /api/jobs/[id]/trash — delete a trashed job for good, right now.
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const g = await guard()
  if ('res' in g) return g.res

  const result = await hardDeleteJob(g.admin, id, g.user.id)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  console.log('[job-trash] deleted for good by user', g.user.id, result.job)
  return new NextResponse(null, { status: 204 })
}
