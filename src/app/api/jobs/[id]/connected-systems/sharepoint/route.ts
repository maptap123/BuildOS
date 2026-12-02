import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  searchSharePointDriveItems,
  listSharePointFolderChildren,
  getSiteRootFolder,
  getFolderByPath,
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

/** Graph search hits don't always carry the folder facet, so fall back to "no file facet and no extension". */
function isFolderLike(r: SPDriveItem) {
  if (r.folder) return true
  if (r.file) return false
  return !/\.[A-Za-z0-9]{1,6}$/.test(r.name)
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

  const params = new URL(req.url).searchParams

  // Browse mode: ?browse=root or ?browse={driveId}!{itemId} → that folder's subfolders.
  const browse = params.get('browse')
  if (browse) {
    try {
      let driveId: string, folderId: string, name = 'Documents'
      if (browse === 'root') {
        // Start inside JDC/Jobs. The drive comes from folders already matched/linked (known good),
        // falling back to the configured site, so a bad SHAREPOINT_SITE_URL can't break browsing.
        let drive = ''
        const { data: known } = await admin.from('job_external_links').select('raw_metadata')
          .eq('provider', 'sharepoint').not('raw_metadata', 'is', null).limit(5)
        for (const k of known ?? []) {
          const d = ((k.raw_metadata as Record<string, unknown>)?.parentReference as Record<string, unknown> | undefined)?.driveId
          if (typeof d === 'string' && d) { drive = d; break }
        }
        let start: SPDriveItem | null = null
        if (drive) start = await getFolderByPath(drive, 'JDC/Jobs').catch(() => null)
        if (!start) {
          const root = await getSiteRootFolder()
          drive = root.parentReference?.driveId ?? drive
          start = (drive ? await getFolderByPath(drive, 'JDC/Jobs').catch(() => null) : null) ?? root
        }
        driveId = drive
        folderId = start.id
        name = start.name
      } else {
        if (!/^[A-Za-z0-9!_\-=.$]+$/.test(browse) || !browse.includes('!')) {
          return NextResponse.json({ error: 'Invalid folder' }, { status: 400 })
        }
        const sep = browse.lastIndexOf('!')
        driveId = browse.slice(0, sep); folderId = browse.slice(sep + 1)
        name = params.get('name') ?? ''
      }
      if (!driveId) throw new Error('Could not determine the document library.')
      const kids = await listSharePointFolderChildren(driveId, folderId, true)
      const folders = kids
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        .map(k => ({ ...toFolder(k), composite: `${driveId}!${k.id}` }))
      return NextResponse.json({ current: { composite: `${driveId}!${folderId}`, name }, folders })
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not open folder' }, { status: 502 })
    }
  }

  const q = params.get('search')?.trim() ?? ''
  if (q.length < 2) return NextResponse.json({ folders: [] })
  try {
    // Graph search treats "-" as NOT and punctuation as noise, so normalize to plain words.
    const words = q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w.length >= 2)
    if (!words.length) return NextResponse.json({ folders: [] })
    const queries = Array.from(new Set([words.join(' '), ...words.filter(w => w.length >= 3)])).slice(0, 4)

    const settled = await Promise.allSettled(queries.map(s => searchSharePointDriveItems(s, 100)))
    const ok = settled.filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof searchSharePointDriveItems>>> => r.status === 'fulfilled')
    if (!ok.length) {
      const why = settled.find(r => r.status === 'rejected') as PromiseRejectedResult | undefined
      throw new Error(why?.reason instanceof Error ? why.reason.message : 'Search failed')
    }

    if (params.get('debug')) {
      return NextResponse.json({
        queries,
        statuses: settled.map(r => r.status === 'fulfilled' ? { hits: r.value.length, folders: r.value.filter(h => isFolderLike(h.resource)).length, sample: r.value.slice(0, 4).map(h => `${h.resource.name} | folder=${!!h.resource.folder} file=${!!h.resource.file} | ${h.resource.parentReference?.path ?? ''}`) } : { error: String(r.reason).slice(0, 300) }),
      })
    }
    const seen = new Map<string, { score: number; folder: ReturnType<typeof toFolder> }>()
    for (const r of ok) for (const h of r.value) {
      if (!isFolderLike(h.resource) || seen.has(h.resource.id)) continue
      const hay = `${h.resource.name} ${h.resource.parentReference?.path ?? ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
      const nameHay = h.resource.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
      const score = words.filter(w => hay.includes(w)).length * 2 + words.filter(w => nameHay.includes(w)).length
      if (score > 0) seen.set(h.resource.id, { score, folder: toFolder(h.resource) })
    }
    const folders = [...seen.values()].sort((a, b) => b.score - a.score).slice(0, 25).map(x => x.folder)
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
