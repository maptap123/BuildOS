import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import { resolveFolderByUrl } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { browseFolders, searchFolders, toFolder, PickerInputError } from '@/lib/integrations/microsoft/folderPicker'

export const maxDuration = 30

type Params = { params: Promise<{ id: string }> }

async function currentUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

/**
 * GET                      → the lead's linked folder ({ folder: {url, path} | null })
 * GET ?browse=root|{id}    → subfolders (needs lead edit)
 * GET ?search=term         → matching folders (needs lead edit)
 */
export async function GET(req: Request, { params }: Params) {
  const { id } = await params
  const user = await currentUser()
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
      if (browse) return NextResponse.json(await browseFolders(admin, browse, search.get('name')))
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
  const { data: lead } = await admin.from('leads')
    .select('sharepoint_folder_url, sharepoint_folder_path').eq('id', id).single()
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  return NextResponse.json({
    folder: lead.sharepoint_folder_url ? { url: lead.sharepoint_folder_url, path: lead.sharepoint_folder_path } : null,
  })
}

/**
 * POST { action: 'url' | 'select', url }   link a folder (paste a link, or pick from browse/search)
 * POST { action: 'unlink' }                detach it
 */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_edit'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: { action?: string; url?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }

  const { data: lead } = await admin.from('leads').select('id, converted_job_id').eq('id', id).single()
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })

  try {
    if (body.action === 'url' || body.action === 'select') {
      if (!body.url?.trim()) return NextResponse.json({ error: 'A folder link is required.' }, { status: 400 })
      const item = await resolveFolderByUrl(body.url.trim())
      const f = toFolder(item)
      const { error } = await admin.from('leads').update({
        sharepoint_folder_url: f.web_url,
        sharepoint_folder_path: f.path,
        sharepoint_drive_item_id: f.drive_id ? `${f.drive_id}!${f.id}` : f.id,
      }).eq('id', id)
      if (error) throw new Error(error.message)
      await admin.from('lead_activities').insert({ lead_id: id, kind: 'note', note: `Linked folder: ${f.path}`, created_by: user.id })
      return NextResponse.json({ ok: true, folder: { url: f.web_url, path: f.path } })
    }

    if (body.action === 'unlink') {
      const { error } = await admin.from('leads').update({
        sharepoint_folder_url: null, sharepoint_folder_path: null, sharepoint_drive_item_id: null,
      }).eq('id', id)
      if (error) throw new Error(error.message)
      return NextResponse.json({ ok: true, folder: null })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed' }, { status: 502 })
  }
}
