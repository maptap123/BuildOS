import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const auth = await requireAccess('jobs', 'view')
  if ('error' in auth) return auth.error
  const { access, db: admin } = auth

  const [{ data: job, error: jobErr }, { data: links }] = await Promise.all([
    admin
      .from('jobs')
      .select('id, name, job_number, client_name, sharepoint_folder_url, sharepoint_folder_path, sharepoint_drive_item_id, documents_sync_status, documents_last_checked_at, documents_sync_error')
      .eq('id', id)
      .single(),
    // Explicit columns, never raw_metadata: for QuickBooks links that is the raw QB
    // customer record, which carries the job's Balance / BalanceWithJobs. Every job
    // viewer (crew included) loads this route from the job page.
    admin
      .from('job_external_links')
      .select('id, provider, display_name, external_url, external_path, link_type, status, confidence, created_at')
      .eq('job_id', id)
      .order('created_at', { ascending: false }),
  ])

  if (jobErr || !job) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({
    can_manage_quickbooks: access.isOffice,
    job: {
      id:                       job.id,
      name:                     job.name,
      job_number:               job.job_number,
      client_name:              job.client_name,
      sharepoint_folder_url:    job.sharepoint_folder_url,
      sharepoint_folder_path:   job.sharepoint_folder_path,
      sharepoint_drive_item_id: job.sharepoint_drive_item_id,
      documents_sync_status:    job.documents_sync_status ?? 'not_linked',
      documents_last_checked_at: job.documents_last_checked_at,
      documents_sync_error:     job.documents_sync_error,
    },
    links: links ?? [],
  })
}
