import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import { resolveFolderByUrl } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { browseFolders, searchFolders, toFolder, PickerInputError } from '@/lib/integrations/microsoft/folderPicker'

export const maxDuration = 30

type Params = { params: Promise<{ id: string }> }

/**
 * Same contract as /api/leads/[id]/folder, for a proposal page's own folder:
 *   GET                  → { folder: {url, path} | null }
 *   GET ?browse=lead     → subfolders of the lead's job folder (falls back to the library root)
 *   GET ?browse={id}     → subfolders of that folder;  ?search=term → matching folders
 *   POST { action: 'url' | 'select', url } / { action: 'unlink' }
 */
export async function GET(req: Request, { params }: Params) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()

  const search = new URL(req.url).searchParams
  const browse = search.get('browse')
  const q = search.get('search')?.trim() ?? ''

  if (browse || q) {
    if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_edit'))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    try {
      if (browse) {
        let target = browse
        let name = search.get('name')
        if (browse === 'lead') {
          const { data: page } = await admin.from('proposal_pages').select('lead_id').eq('id', id).single()
          const { data: lead } = page
            ? await admin.from('leads').select('sharepoint_folder_path, sharepoint_drive_item_id').eq('id', page.lead_id).single()
            : { data: null }
          if (lead?.sharepoint_drive_item_id?.includes('!')) {
            target = lead.sharepoint_drive_item_id
            name = (lead.sharepoint_folder_path ?? '').split('/').filter(Boolean).pop() ?? 'Job folder'
          } else {
            target = 'root'
          }
        }
        return NextResponse.json(await browseFolders(admin, target, name))
      }
      if (q.length < 2) return NextResponse.json({ folders: [] })
      return NextResponse.json({ folders: await searchFolders(q) })
    } catch (e) {
      const status = e instanceof PickerInputError ? 400 : 502
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Folder lookup failed' }, { status })
    }
  }

  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_view'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { data: page } = await admin.from('proposal_pages')
    .select('sharepoint_folder_url, sharepoint_folder_path').eq('id', id).single()
  if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 })
  return NextResponse.json({
    folder: page.sharepoint_folder_url ? { url: page.sharepoint_folder_url, path: page.sharepoint_folder_path } : null,
  })
}

export async function POST(req: Request, { params }: Params) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_edit'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: { action?: string; url?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }

  const { data: page } = await admin.from('proposal_pages').select('id').eq('id', id).single()
  if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 })

  try {
    if (body.action === 'url' || body.action === 'select') {
      if (!body.url?.trim()) return NextResponse.json({ error: 'A folder link is required.' }, { status: 400 })
      const f = toFolder(await resolveFolderByUrl(body.url.trim()))
      const { error } = await admin.from('proposal_pages').update({
        sharepoint_folder_url: f.web_url,
        sharepoint_folder_path: f.path,
        sharepoint_drive_item_id: f.drive_id ? `${f.drive_id}!${f.id}` : f.id,
        updated_at: new Date().toISOString(),
      }).eq('id', id)
      if (error) throw new Error(error.message)
      return NextResponse.json({ ok: true, folder: { url: f.web_url, path: f.path } })
    }

    if (body.action === 'unlink') {
      const { error } = await admin.from('proposal_pages').update({
        sharepoint_folder_url: null, sharepoint_folder_path: null, sharepoint_drive_item_id: null,
        updated_at: new Date().toISOString(),
      }).eq('id', id)
      if (error) throw new Error(error.message)
      return NextResponse.json({ ok: true, folder: null })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed' }, { status: 502 })
  }
}
