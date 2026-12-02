import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import {
  listFolderWithinRoot,
  resolveFolderByUrl,
  type SPDriveItem,
} from '@/lib/integrations/microsoft/sharepointReadOnlyClient'

type Params = { params: Promise<{ id: string }> }

/**
 * Files in the lead's linked SharePoint/OneDrive folder; ?folder={itemId} opens a subfolder
 * (only if it sits inside the linked folder). Same response shape as the job files endpoint.
 */
export async function GET(req: Request, { params }: Params) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_view'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: lead } = await admin.from('leads')
    .select('sharepoint_folder_url, sharepoint_folder_path, sharepoint_drive_item_id').eq('id', id).single()
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })

  const meta = {
    isAdmin: false,
    folderUrl: (lead.sharepoint_folder_url as string | null) ?? null,
    folderPath: (lead.sharepoint_folder_path as string | null) ?? null,
    syncError: null as string | null,
  }
  if (!lead.sharepoint_folder_url) {
    return NextResponse.json({ linked: false, files: [], syncStatus: 'not_linked', ...meta })
  }

  const folder = new URL(req.url).searchParams.get('folder')
  let items: SPDriveItem[] | null = null
  let currentFolderId: string | null = null
  let fileListError: string | null = null
  try {
    let root = lead.sharepoint_drive_item_id as string | null
    if (!root) {
      const item = await resolveFolderByUrl(lead.sharepoint_folder_url as string)
      root = `${item.parentReference?.driveId}!${item.id}`
    }
    const listed = await listFolderWithinRoot(root, folder)
    items = listed.items
    currentFolderId = listed.folderId
  } catch (e) {
    fileListError = e instanceof Error ? e.message : 'SharePoint fetch failed'
  }
  if (!items) {
    return NextResponse.json({ linked: false, files: [], syncStatus: 'linked', fileListError, ...meta })
  }

  const files = items.map(item => ({
    id: item.id,
    name: item.name,
    webUrl: item.webUrl,
    driveId: item.parentReference?.driveId ?? null,
    size: item.size ?? null,
    mimeType: item.file?.mimeType ?? null,
    isFolder: !!item.folder,
    lastModified: item.lastModifiedDateTime ?? null,
    visibility: 'all' as const,
  }))
  return NextResponse.json({ linked: true, files, folderId: currentFolderId, syncStatus: 'linked', ...meta })
}
