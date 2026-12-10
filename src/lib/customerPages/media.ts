import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  fetchSharePointItemContent, getDriveItem, isItemInsideRoot, listFolderWithinRoot, resolveFolderByUrl,
} from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import type { MediaRef } from './view'
import { ActionError, type CustomerPageRow } from './server'

// Photos and files on the Customer Page (issue #18). The office picks a photo (from the Job's
// Daily Logs, or uploaded) or a file from the Job's folder (floor plans, PDFs, spec sheets).
// Nothing in the Daily Logs or the folder reaches the Client unless someone picks it, and a
// picked one is served only through the page's link while it is shown. A folder file is copied
// into the page's private storage when picked, so the Client gets exactly what was picked.

type Admin = SupabaseClient

export const MEDIA_BUCKET = 'customer-page-media'
export const LOG_PHOTO_BUCKET = 'job-photos'
const MAX_FILE_BYTES = 50 * 1024 * 1024
const ITEM_ID = /^[A-Za-z0-9_\-=.$!]+$/

export interface MediaRow {
  id: string
  customer_page_id: string
  kind: 'photo' | 'file'
  source: 'upload' | 'log_photo' | 'job_folder'
  storage_path: string | null
  log_photo_id: string | null
  file_name: string
  mime_type: string | null
  size_bytes: number | null
  source_item_id: string | null
  caption: string | null
}

export const MEDIA_SELECT = 'id, customer_page_id, kind, source, storage_path, log_photo_id, file_name, mime_type, size_bytes, source_item_id, caption'

export type PhotoSource = { source: 'upload'; storage_path: string } | { source: 'log_photo'; log_photo_id: string }

export type MediaAction =
  | { action: 'add_photo'; photo: PhotoSource; caption: string | null; shown: boolean }
  /** drive_item_id is the SharePoint drive item, never a Customer Page item id. */
  | { action: 'add_file'; drive_item_id: string; caption: string | null; shown: boolean }

/* eslint-disable @typescript-eslint/no-explicit-any */
/** The add-a-photo / add-a-file office actions; undefined when the body is some other action. */
export function parseMediaAction(body: any): MediaAction | null | undefined {
  const caption = typeof body?.caption === 'string' && body.caption.trim() ? body.caption.trim().slice(0, 200) : null
  const shown = body?.shown === true
  if (body?.action === 'add_photo') {
    if (body.source === 'upload' && typeof body.storage_path === 'string' && body.storage_path) {
      return { action: 'add_photo', photo: { source: 'upload', storage_path: body.storage_path }, caption, shown }
    }
    if (body.source === 'log_photo' && typeof body.log_photo_id === 'string' && body.log_photo_id) {
      return { action: 'add_photo', photo: { source: 'log_photo', log_photo_id: body.log_photo_id }, caption, shown }
    }
    return null
  }
  if (body?.action === 'add_file') {
    return typeof body.drive_item_id === 'string' && ITEM_ID.test(body.drive_item_id)
      ? { action: 'add_file', drive_item_id: body.drive_item_id, caption, shown }
      : null
  }
  return undefined
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const mediaRef = (m: MediaRow): MediaRef => ({ id: m.id, kind: m.kind, name: m.file_name, mime: m.mime_type, caption: m.caption })

export async function loadMedia(admin: Admin, pageId: string): Promise<MediaRow[]> {
  const { data } = await admin.from('customer_page_media').select(MEDIA_SELECT).eq('customer_page_id', pageId).order('created_at')
  return (data ?? []) as MediaRow[]
}

/** Saves a picked photo for the page and returns its id. */
export async function savePhoto(admin: Admin, page: CustomerPageRow, photo: PhotoSource, caption: string | null, userId: string): Promise<string> {
  let row: Partial<MediaRow>
  if (photo.source === 'log_photo') {
    if (!page.job_id) throw new ActionError('Daily Log photos can be picked once this lead has a job.')
    const { data: lp } = await admin.from('log_photos').select('id, file_name').eq('id', photo.log_photo_id).eq('job_id', page.job_id).maybeSingle()
    if (!lp) throw new ActionError('That photo is not from this job’s Daily Logs.', 404)
    row = { source: 'log_photo', log_photo_id: lp.id, file_name: lp.file_name || 'Daily Log photo', mime_type: null }
  } else {
    if (!photo.storage_path.startsWith(`${page.id}/`) || photo.storage_path.includes('..')) {
      throw new ActionError('That photo upload doesn’t belong to this Customer Page.')
    }
    row = { source: 'upload', storage_path: photo.storage_path, file_name: photo.storage_path.split('/').pop()!, mime_type: null }
  }
  const { data, error } = await admin.from('customer_page_media')
    .insert({ ...row, customer_page_id: page.id, kind: 'photo', caption, created_by: userId }).select('id').single()
  if (error) throw new ActionError(error.message, 500)
  return data.id
}

/** The Job's folder (or, before there is a Job, the Lead's), as "driveId!itemId". Null when none is linked. */
export async function folderRoot(admin: Admin, page: Pick<CustomerPageRow, 'job_id' | 'lead_id'>): Promise<string | null> {
  const candidates: { sharepoint_drive_item_id: string | null; sharepoint_folder_url: string | null }[] = []
  if (page.job_id) {
    const { data } = await admin.from('jobs').select('sharepoint_drive_item_id, sharepoint_folder_url').eq('id', page.job_id).maybeSingle()
    if (data) candidates.push(data)
  }
  if (page.lead_id) {
    const { data } = await admin.from('leads').select('sharepoint_drive_item_id, sharepoint_folder_url').eq('id', page.lead_id).maybeSingle()
    if (data) candidates.push(data)
  }
  for (const c of candidates) {
    if (c.sharepoint_drive_item_id?.includes('!')) return c.sharepoint_drive_item_id
    if (c.sharepoint_folder_url) {
      const item = await resolveFolderByUrl(c.sharepoint_folder_url)
      return `${item.parentReference?.driveId}!${item.id}`
    }
  }
  return null
}

/** The folder's files and subfolders, for the office to pick from. */
export async function listFolder(admin: Admin, page: Pick<CustomerPageRow, 'job_id' | 'lead_id'>, folderId: string | null) {
  const root = await folderRoot(admin, page)
  if (!root) return { linked: false as const, files: [], folderId: null }
  const listed = await listFolderWithinRoot(root, folderId)
  return {
    linked: true as const,
    folderId: listed.folderId,
    files: listed.items.map(i => ({
      id: i.id, name: i.name, isFolder: Boolean(i.folder), size: i.size ?? null,
      mimeType: i.file?.mimeType ?? null, lastModified: i.lastModifiedDateTime ?? null,
    })),
  }
}

/** Pictures a browser shows: a job-folder file of one of these goes on the page as a photo. */
const PHOTO_MIME = /^image\/(jpeg|png|webp|gif)$/

/**
 * Copies one file from the Job's folder into the page's private storage. A picture (JPEG, PNG,
 * WebP, GIF) goes on as a photo, so it shows as a picture and can be the Home photo; anything else
 * as a file. Returns its id and kind.
 */
export async function saveFolderFile(admin: Admin, page: CustomerPageRow, itemId: string, caption: string | null, userId: string, existing: MediaRow[]): Promise<{ id: string; kind: 'photo' | 'file' }> {
  if (existing.some(m => m.source === 'job_folder' && m.source_item_id === itemId)) throw new ActionError('That file is already on the page.', 409)
  const root = await folderRoot(admin, page)
  if (!root) throw new ActionError('This job has no folder linked yet.', 404)
  // The drive comes from our own record, never from the browser.
  const { ok, driveId } = await isItemInsideRoot(root, itemId)
  if (!ok) throw new ActionError('That file is not in this job’s folder.', 404)
  const meta = await getDriveItem(driveId, itemId)
  if ((meta.size ?? 0) > MAX_FILE_BYTES) throw new ActionError(`${meta.name} is over the 50 MB limit.`)
  const res = await fetchSharePointItemContent(driveId, itemId)
  if (!res.ok) throw new ActionError(`Couldn’t download ${meta.name} (${res.status}).`, 502)
  const bytes = new Uint8Array(await res.arrayBuffer())
  const mime = meta.file?.mimeType ?? null
  const kind = mime && PHOTO_MIME.test(mime) ? 'photo' as const : 'file' as const
  const safe = meta.name.replace(/[^\w.\- ]+/g, '_').replace(/ /g, '_').slice(-120)
  const path = `${page.id}/files/${randomUUID()}-${safe}`
  const { error: upErr } = await admin.storage.from(MEDIA_BUCKET).upload(path, bytes, { contentType: mime ?? 'application/octet-stream' })
  if (upErr) throw new ActionError(`Couldn’t store ${meta.name}: ${upErr.message}`, 500)
  const { data, error } = await admin.from('customer_page_media').insert({
    customer_page_id: page.id, kind, source: 'job_folder', storage_path: path, file_name: meta.name,
    mime_type: mime, size_bytes: bytes.byteLength, source_item_id: itemId, caption, created_by: userId,
  }).select('id').single()
  if (error) {
    await admin.storage.from(MEDIA_BUCKET).remove([path])
    throw new ActionError(error.message, 500)
  }
  return { id: data.id, kind }
}

/** Takes a photo or file off the page for good: its row, its item (by cascade) and any copy we stored. */
export async function deleteMedia(admin: Admin, m: MediaRow) {
  await admin.from('customer_page_media').delete().eq('id', m.id)
  // A Daily Log photo stays in the Daily Log; only our own copies are removed.
  if (m.source !== 'log_photo' && m.storage_path) await admin.storage.from(MEDIA_BUCKET).remove([m.storage_path])
}

/** The bytes of one page photo or file, wherever it is stored. */
export async function mediaBytes(admin: Admin, m: MediaRow): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  let bucket = MEDIA_BUCKET
  let path = m.storage_path
  if (m.source === 'log_photo') {
    const { data } = await admin.from('log_photos').select('storage_path').eq('id', m.log_photo_id!).maybeSingle()
    bucket = LOG_PHOTO_BUCKET
    path = data?.storage_path ?? null
  }
  if (!path) return null
  const { data } = await admin.storage.from(bucket).download(path)
  if (!data) return null
  return { bytes: await data.arrayBuffer(), type: m.mime_type || data.type || 'application/octet-stream' }
}

/** Types a browser may show in the page; anything else (SVG, HTML, Office files) always downloads. */
const INLINE = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp'])

/** Headers for serving a page photo or file: view in the browser when safe, else (or when asked) download. */
export function mediaHeaders(name: string, type: string, download: boolean): Record<string, string> {
  const safeType = type.split(';')[0].trim().toLowerCase() || 'application/octet-stream'
  const inline = !download && INLINE.has(safeType)
  const ascii = name.replace(/[^\x20-\x7e]+/g, '_').replace(/["\\]/g, '_') || 'file'
  return {
    'Content-Type': INLINE.has(safeType) ? safeType : 'application/octet-stream',
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'X-Content-Type-Options': 'nosniff',
    // Browsers refuse to show a PDF in a sandbox; their PDF viewer runs no page script anyway.
    ...(inline && safeType === 'application/pdf' ? {} : { 'Content-Security-Policy': "default-src 'none'; sandbox" }),
    // Hiding an item or turning off the link must take effect at once: never cached.
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  }
}
