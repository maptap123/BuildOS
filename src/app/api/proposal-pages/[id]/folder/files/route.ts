import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'
import { resolveFolderByUrl } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { listFolderFiles } from '@/lib/proposalPages/folderFiles'

export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

/** What's in the page's linked folder that can be imported, and what's already been imported. */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params
  const auth = await requireAccess('leads', 'edit')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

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
