import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { resolveFolderByUrl } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { browseFolders, searchFolders, linkFolderToJob as linkFolder, toFolder, PickerInputError } from '@/lib/integrations/microsoft/folderPicker'

export const maxDuration = 30

async function authorize() {
  const auth = await requireAccess()
  if ('error' in auth) return auth
  if (!auth.access.can('jobs', 'edit') && !auth.access.can('admin', 'view')) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return auth
}

/** GET ?browse=root|{driveId}!{itemId} → subfolders; GET ?search=term → matching folders. */
export async function GET(req: Request) {
  const auth = await authorize()
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const params = new URL(req.url).searchParams

  const browse = params.get('browse')
  if (browse) {
    try {
      return NextResponse.json(await browseFolders(admin, browse, params.get('name')))
    } catch (e) {
      const status = e instanceof PickerInputError ? 400 : 502
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not open folder' }, { status })
    }
  }

  const q = params.get('search')?.trim() ?? ''
  if (q.length < 2) return NextResponse.json({ folders: [] })
  try {
    return NextResponse.json({ folders: await searchFolders(q) })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Search failed' }, { status: 502 })
  }
}

/**
 * POST body:
 *  { action: 'url', url }            paste a SharePoint/OneDrive folder link
 *  { action: 'select', url }         pick a search result (its web_url)
 *  { action: 'approve', link_id }    accept an auto-match candidate
 *  { action: 'reject', link_id }     dismiss an auto-match candidate
 *  { action: 'unlink' }              detach the folder from the job
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await authorize()
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  let body: { action?: string; url?: string; link_id?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }

  try {
    if (body.action === 'url' || body.action === 'select') {
      if (!body.url?.trim()) return NextResponse.json({ error: 'A folder link is required.' }, { status: 400 })
      const item = await resolveFolderByUrl(body.url.trim())
      await linkFolder(admin, id, item, 'admin')
      return NextResponse.json({ ok: true, folder: toFolder(item) })
    }

    if (body.action === 'approve' || body.action === 'reject') {
      if (!body.link_id) return NextResponse.json({ error: 'link_id is required.' }, { status: 400 })
      const { data: link } = await admin.from('job_external_links').select('*')
        .eq('id', body.link_id).eq('job_id', id).eq('provider', 'sharepoint').single()
      if (!link) return NextResponse.json({ error: 'Link not found' }, { status: 404 })

      if (body.action === 'reject') {
        await admin.from('job_external_links').update({ status: 'rejected', matched_by: 'admin' }).eq('id', link.id)
        const { count } = await admin.from('job_external_links').select('id', { count: 'exact', head: true })
          .eq('job_id', id).eq('provider', 'sharepoint').in('status', ['candidate', 'linked'])
        if (!count) await admin.from('jobs').update({ documents_sync_status: 'not_linked' }).eq('id', id)
        return NextResponse.json({ ok: true })
      }

      // Approve: re-resolve from the stored URL so the job gets a verified drive ID.
      if (!link.external_url) throw new Error('This link has no folder URL.')
      const item = await resolveFolderByUrl(link.external_url)
      await linkFolder(admin, id, item, 'admin')
      return NextResponse.json({ ok: true, folder: toFolder(item) })
    }

    if (body.action === 'unlink') {
      await admin.from('job_external_links').update({ status: 'rejected' })
        .eq('job_id', id).eq('provider', 'sharepoint').in('status', ['linked', 'candidate'])
      await admin.from('jobs').update({
        sharepoint_folder_url: null, sharepoint_folder_path: null, sharepoint_drive_item_id: null,
        documents_sync_status: 'not_linked', documents_sync_error: null,
      }).eq('id', id)
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed' }, { status: 502 })
  }
}
