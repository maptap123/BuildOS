import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import {
  fetchSharePointItemContent,
  getDriveItem,
  isItemInsideRoot,
  resolveFolderByUrl,
} from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { classify, guessMime } from '@/lib/proposalPages/folderFiles'

export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

const MAX_BYTES = 100 * 1024 * 1024

/**
 * Copy ONE file from the page's linked folder into the page's media. The browser calls this once
 * per file so a big video can't push a single request past the function time limit.
 *   photos/videos → public `proposal-assets` bucket (customers see them on the page)
 *   documents     → private `lead-files` bucket (only the team and Claude read them)
 */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_edit'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const itemId = typeof body.item_id === 'string' ? body.item_id : ''
  if (!/^[A-Za-z0-9_\-=.$!]+$/.test(itemId)) return NextResponse.json({ error: 'Invalid file' }, { status: 400 })

  const { data: page } = await admin.from('proposal_pages')
    .select('lead_id, sharepoint_folder_url, sharepoint_drive_item_id').eq('id', id).single()
  if (!page?.sharepoint_folder_url) return NextResponse.json({ error: 'No folder linked' }, { status: 404 })

  const { data: existing } = await admin.from('proposal_page_assets')
    .select('id').eq('page_id', id).eq('source_item_id', itemId).maybeSingle()
  if (existing) return NextResponse.json({ skipped: true })

  try {
    let root = page.sharepoint_drive_item_id as string | null
    if (!root?.includes('!')) {
      const item = await resolveFolderByUrl(page.sharepoint_folder_url as string)
      root = `${item.parentReference?.driveId}!${item.id}`
    }
    // The file must really sit inside the linked folder — the drive comes from our record, never the client.
    const { ok, driveId } = await isItemInsideRoot(root, itemId)
    if (!ok) return NextResponse.json({ error: 'File is not in the linked folder' }, { status: 404 })

    const meta = await getDriveItem(driveId, itemId)
    const kind = classify(meta.name)
    if (!kind) return NextResponse.json({ error: `${meta.name} isn't a supported file type` }, { status: 400 })
    if ((meta.size ?? 0) > MAX_BYTES) {
      return NextResponse.json({ error: `${meta.name} is over the 100 MB limit` }, { status: 400 })
    }

    const res = await fetchSharePointItemContent(driveId, itemId)
    if (!res.ok) throw new Error(`Couldn't download ${meta.name} (${res.status})`)
    const bytes = new Uint8Array(await res.arrayBuffer())

    const mime = guessMime(meta.name, meta.file?.mimeType ?? null)
    const bucket = kind === 'media' ? 'proposal-assets' : 'lead-files'
    const safe = meta.name.replace(/[^\w.\- ]+/g, '_').replace(/ /g, '_')
    const path = kind === 'media'
      ? `${id}/${crypto.randomUUID()}-${safe}`
      : `${page.lead_id}/proposal-pages/${id}/${crypto.randomUUID()}-${safe}`

    const { error: upErr } = await admin.storage.from(bucket).upload(path, bytes, { contentType: mime ?? undefined })
    if (upErr) throw new Error(`Couldn't store ${meta.name}: ${upErr.message}`)

    const { data, error } = await admin.from('proposal_page_assets').insert({
      page_id: id, bucket, storage_path: path, file_name: meta.name, mime_type: mime,
      size_bytes: bytes.byteLength, source_item_id: itemId,
    }).select('id, page_id, bucket, storage_path, file_name, mime_type, size_bytes, caption, sort_order').single()
    if (error) {
      await admin.storage.from(bucket).remove([path])
      throw new Error(error.message)
    }
    return NextResponse.json({
      ...data,
      url: bucket === 'proposal-assets' ? admin.storage.from(bucket).getPublicUrl(path).data.publicUrl : null,
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Import failed' }, { status: 502 })
  }
}
