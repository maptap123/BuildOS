import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  searchSharePointDriveItems,
  resolveFolderByUrl,
  type SPDriveItem,
} from '@/lib/integrations/microsoft/sharepointReadOnlyClient'

export const maxDuration = 30

type Admin = ReturnType<typeof createAdminClient>

async function authorize(admin: Admin) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const [{ data: jobPerm }, { data: adminPerm }] = await Promise.all([
    admin.from('user_permissions').select('can_edit').eq('user_id', user.id).eq('module', 'jobs').single(),
    admin.from('user_permissions').select('can_view').eq('user_id', user.id).eq('module', 'admin').single(),
  ])
  if (!jobPerm?.can_edit && !adminPerm?.can_view) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user }
}

function toFolder(item: SPDriveItem) {
  const parent = item.parentReference?.path ?? ''
  return {
    id: item.id,
    name: item.name,
    web_url: item.webUrl,
    path: parent ? `${parent}/${item.name}` : item.name,
    drive_id: item.parentReference?.driveId ?? null,
  }
}

/** Make `item` THE folder for this job: one linked folder at a time. */
async function linkFolder(admin: Admin, jobId: string, item: SPDriveItem, matchedBy: string) {
  const f = toFolder(item)
  const now = new Date().toISOString()

  // Retire any other linked folder so there is exactly one.
  await admin.from('job_external_links')
    .update({ status: 'rejected' })
    .eq('job_id', jobId).eq('provider', 'sharepoint').eq('status', 'linked').neq('external_id', f.id)

  const { error: linkErr } = await admin.from('job_external_links').upsert(
    {
      job_id: jobId, provider: 'sharepoint', external_id: f.id, display_name: f.name,
      external_url: f.web_url, external_path: f.path, link_type: 'folder',
      status: 'linked', confidence: 1, match_reason: 'manually selected',
      matched_by: matchedBy, raw_metadata: item as unknown as Record<string, unknown>,
      last_verified_at: now,
    },
    { onConflict: 'job_id,provider,external_id' }
  )
  if (linkErr) throw new Error(linkErr.message)

  const { error: jobErr } = await admin.from('jobs').update({
    sharepoint_folder_url: f.web_url,
    sharepoint_folder_path: f.path,
    sharepoint_drive_item_id: f.drive_id ? `${f.drive_id}!${f.id}` : f.id,
    documents_sync_status: 'linked',
    documents_last_checked_at: now,
    documents_sync_error: null,
  }).eq('id', jobId)
  if (jobErr) throw new Error(jobErr.message)
}

/** GET ?search=term → folders matching the term (folders only). */
export async function GET(req: Request) {
  const admin = createAdminClient()
  const auth = await authorize(admin)
  if (auth.error) return auth.error

  const q = new URL(req.url).searchParams.get('search')?.trim() ?? ''
  if (q.length < 2) return NextResponse.json({ folders: [] })
  try {
    const hits = await searchSharePointDriveItems(q, 40)
    const folders = hits.filter(h => h.resource.folder).map(h => toFolder(h.resource))
    return NextResponse.json({ folders })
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
  const admin = createAdminClient()
  const auth = await authorize(admin)
  if (auth.error) return auth.error
  const who = auth.user!.id

  let body: { action?: string; url?: string; link_id?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }

  try {
    if (body.action === 'url' || body.action === 'select') {
      if (!body.url?.trim()) return NextResponse.json({ error: 'A folder link is required.' }, { status: 400 })
      const item = await resolveFolderByUrl(body.url.trim())
      await linkFolder(admin, id, item, `user:${who}`)
      return NextResponse.json({ ok: true, folder: toFolder(item) })
    }

    if (body.action === 'approve' || body.action === 'reject') {
      if (!body.link_id) return NextResponse.json({ error: 'link_id is required.' }, { status: 400 })
      const { data: link } = await admin.from('job_external_links').select('*')
        .eq('id', body.link_id).eq('job_id', id).eq('provider', 'sharepoint').single()
      if (!link) return NextResponse.json({ error: 'Link not found' }, { status: 404 })

      if (body.action === 'reject') {
        await admin.from('job_external_links').update({ status: 'rejected', matched_by: `user:${who}` }).eq('id', link.id)
        const { count } = await admin.from('job_external_links').select('id', { count: 'exact', head: true })
          .eq('job_id', id).eq('provider', 'sharepoint').in('status', ['candidate', 'linked'])
        if (!count) await admin.from('jobs').update({ documents_sync_status: 'not_linked' }).eq('id', id)
        return NextResponse.json({ ok: true })
      }

      // Approve: re-resolve from the stored URL so the job gets a verified drive ID.
      const item = await resolveFolderByUrl(link.external_url)
      await linkFolder(admin, id, item, `user:${who}`)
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
