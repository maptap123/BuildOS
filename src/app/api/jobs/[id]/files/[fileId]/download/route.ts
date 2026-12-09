import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { sharePointFileResponse } from '@/lib/integrations/microsoft/fileResponse'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const { id: jobId, fileId } = await params
  const { searchParams } = new URL(req.url)
  const driveId = searchParams.get('driveId')

  if (!driveId) {
    return NextResponse.json({ error: 'driveId query param is required' }, { status: 400 })
  }

  const auth = await requireAccess('jobs', 'view')
  if ('error' in auth) return auth.error
  const { access, db: admin } = auth

  const isAdmin = access.can('admin', 'view')

  // Non-admins may only download files explicitly shared with all users
  if (!isAdmin) {
    const { data: perm } = await admin
      .from('job_file_permissions')
      .select('visibility')
      .eq('job_id', jobId)
      .eq('sharepoint_item_id', fileId)
      .single()

    if (perm?.visibility !== 'all') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  try {
    return await sharePointFileResponse(req, driveId, fileId)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch file'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
