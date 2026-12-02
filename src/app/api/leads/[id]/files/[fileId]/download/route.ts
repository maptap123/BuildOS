import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import {
  fetchSharePointItemContent,
  isItemInsideRoot,
  resolveFolderByUrl,
} from '@/lib/integrations/microsoft/sharepointReadOnlyClient'

/**
 * Download one file from the lead's linked folder (or any subfolder of it). The file must actually
 * sit inside that folder, and the drive comes from the lead's stored folder, never the query string.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> }
) {
  const { id, fileId } = await params
  if (!/^[A-Za-z0-9_\-=.$!]+$/.test(fileId)) return NextResponse.json({ error: 'Invalid file' }, { status: 400 })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_view'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: lead } = await admin.from('leads')
    .select('sharepoint_folder_url, sharepoint_drive_item_id').eq('id', id).single()
  if (!lead?.sharepoint_folder_url) return NextResponse.json({ error: 'No folder linked' }, { status: 404 })

  try {
    let root = lead.sharepoint_drive_item_id as string | null
    if (!root) {
      const item = await resolveFolderByUrl(lead.sharepoint_folder_url as string)
      root = `${item.parentReference?.driveId}!${item.id}`
    }
    const { ok, driveId } = await isItemInsideRoot(root, fileId)
    if (!ok) return NextResponse.json({ error: "File is not in this lead's folder" }, { status: 404 })

    const graphRes = await fetchSharePointItemContent(driveId, fileId)
    if (!graphRes.ok) {
      return NextResponse.json({ error: `SharePoint fetch failed (${graphRes.status})` }, { status: 502 })
    }
    return new NextResponse(graphRes.body, {
      headers: {
        'Content-Type': graphRes.headers.get('content-type') ?? 'application/octet-stream',
        'Content-Disposition': graphRes.headers.get('content-disposition') ?? 'attachment',
        'Cache-Control': 'private, no-cache',
      },
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Failed to fetch file' }, { status: 502 })
  }
}
