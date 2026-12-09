import { requireAccess } from '@/lib/access/server'
import { convertAcceptedProposalToJob } from '@/lib/proposals/conversion'
import { carryLeadFolderToJob } from '@/lib/leads/carryFolderToJob'
import { NextResponse } from 'next/server'

type Params = { params: Promise<{ id: string }> }

/** Conversion saves/reuses one job before the office project-setup step. QBO failure cannot recreate it. */
export async function POST(request: Request, { params }: Params) {
  const { id } = await params
  const auth = await requireAccess()
  if ('error' in auth) return auth.error
  const { user, access, db: admin } = auth
  if (!access.can('jobs', 'create')) return NextResponse.json({ error: 'You do not have permission to create jobs.' }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  const estimateId = typeof body.estimate_id === 'string' ? body.estimate_id : null
  if (estimateId) {
    try {
      const result = await convertAcceptedProposalToJob({ admin, leadId: id, estimateId, actorUserId: user.id })
      const folder_note = await carryLeadFolderToJob(admin, id, result.job.id)
      return NextResponse.json({ ...result, folder_note }, { status: result.reused_existing_job ? 200 : 201 })
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed to convert proposal.' }, { status: 500 })
    }
  }
  const { data: lead, error: leadErr } = await admin.from('leads').select('*').eq('id', id).single()
  if (leadErr || !lead) return NextResponse.json({ error: 'Lead not found.' }, { status: 404 })
  if (lead.converted_job_id) return NextResponse.json({ error: 'This lead has already been converted to a job.', job_id: lead.converted_job_id }, { status: 409 })
  const { data: jobData, error } = await admin.rpc('ensure_lead_conversion_job', { p_lead_id: id, p_actor: user.id, p_seed: { status: 'presale' } })
  const job = jobData as unknown as { id: string; job_number: string } | null
  if (error || !job) return NextResponse.json({ error: 'Could not save conversion. No separate job was created. Check the project-setup migration and retry.' }, { status: 500 })
  await admin.from('lead_activities').insert({ lead_id: id, note: `Converted to job ${job.job_number}.`, created_by: user.id })
  const folder_note = await carryLeadFolderToJob(admin, id, job.id)
  return NextResponse.json({ job, folder_note }, { status: 201 })
}
