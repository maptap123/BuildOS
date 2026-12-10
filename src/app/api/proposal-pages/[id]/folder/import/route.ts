import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'
import { resolveFolderByUrl } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { FolderImportError, importFolderFile } from '@/lib/proposalPages/importFolderFile'

export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

/**
 * Copy ONE file from the page's linked folder into the page's media. The browser calls this once
 * per file so a big video can't push a single request past the function time limit.
 *   photos/videos → public `proposal-assets` bucket (customers see them on the page)
 *   documents     → private `lead-files` bucket (only the team and Claude read them)
 */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params
  const auth = await requireAccess('leads', 'edit')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const body = await req.json().catch(() => ({}))
  const itemId = typeof body.item_id === 'string' ? body.item_id : ''
  if (!/^[A-Za-z0-9_\-=.$!]+$/.test(itemId)) return NextResponse.json({ error: 'Invalid file' }, { status: 400 })

  const { data: page } = await admin.from('proposal_pages')
    .select('lead_id, sharepoint_folder_url, sharepoint_drive_item_id').eq('id', id).single()
  if (!page?.sharepoint_folder_url) return NextResponse.json({ error: 'No folder linked' }, { status: 404 })

  try {
    let root = page.sharepoint_drive_item_id as string | null
    if (!root?.includes('!')) {
      const item = await resolveFolderByUrl(page.sharepoint_folder_url as string)
      root = `${item.parentReference?.driveId}!${item.id}`
    }
    const asset = await importFolderFile(admin, { root, proposalId: id, leadId: page.lead_id, itemId, documents: 'private' })
    if (asset.skipped) return NextResponse.json({ skipped: true })
    return NextResponse.json(asset)
  } catch (e) {
    if (e instanceof FolderImportError) return NextResponse.json({ error: e.message }, { status: e.status })
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Import failed' }, { status: 502 })
  }
}
