import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import { resolveFolderByUrl } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { listFolderFiles } from '@/lib/proposalPages/folderFiles'

export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

/** What's in the page's linked folder that can be imported, and what's already been imported. */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_edit'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: page } = await admin.from('proposal_pages')
    .select('sharepoint_folder_url, sharepoint_drive_item_id').eq('id', id).single()
  if (!page?.sharepoint_folder_url) return NextResponse.json({ error: 'No folder linked' }, { status: 404 })

  try {
    let root = page.sharepoint_drive_item_id as string | null
    if (!root?.includes('!')) {
      const item = await resolveFolderByUrl(page.sharepoint_folder_url as string)
      root = `${item.parentReference?.driveId}!${item.id}`
    }
    const files = await listFolderFiles(root)
    const { data: done } = await admin.from('proposal_page_assets')
      .select('source_item_id').eq('page_id', id).not('source_item_id', 'is', null)
    const imported = new Set((done ?? []).map(d => d.source_item_id as string))
    return NextResponse.json({ files: files.map(f => ({ ...f, imported: imported.has(f.id) })) })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not read the folder' }, { status: 502 })
  }
}
