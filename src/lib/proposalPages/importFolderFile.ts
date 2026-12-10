import type { createAdminClient } from '@/lib/supabase/admin'
import {
  fetchSharePointItemContent,
  getDriveItem,
  isItemInsideRoot,
} from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { classify, guessMime } from './folderFiles'

type Admin = ReturnType<typeof createAdminClient>

const MAX_BYTES = 100 * 1024 * 1024

export class FolderImportError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export interface ImportedAsset {
  id: string
  page_id: string
  bucket: string
  storage_path: string
  file_name: string
  mime_type: string | null
  size_bytes: number | null
  caption: string | null
  sort_order: number | null
  url: string | null
  skipped?: boolean
}

/**
 * Copies ONE file from a linked folder ("driveId!itemId" root) into a Proposal's own files.
 * The file must really sit inside that root: the drive comes from our record, never the caller.
 * `documents`: where documents (PDFs etc.) go. 'public' puts them in `proposal-assets` beside the
 * photos so a piece can show them (Draft with Fixer's floor plans); 'private' keeps them in
 * `lead-files` for the team only (the old Claude-written pages). Photos/videos are always public.
 * A file already on the Proposal is returned as it is, marked skipped.
 */
export async function importFolderFile(admin: Admin, opts: {
  root: string
  proposalId: string
  leadId: string | null
  itemId: string
  documents: 'public' | 'private'
}): Promise<ImportedAsset> {
  const { root, proposalId, leadId, itemId } = opts
  if (!/^[A-Za-z0-9_\-=.$!]+$/.test(itemId)) throw new FolderImportError('Invalid file', 400)

  const columns = 'id, page_id, bucket, storage_path, file_name, mime_type, size_bytes, caption, sort_order'
  const { data: existing } = await admin.from('proposal_page_assets').select(columns)
    .eq('page_id', proposalId).eq('source_item_id', itemId).maybeSingle()
  if (existing) return { ...existing, url: publicUrl(admin, existing.bucket, existing.storage_path), skipped: true }

  const { ok, driveId } = await isItemInsideRoot(root, itemId)
  if (!ok) throw new FolderImportError('That file is not in this job’s folder.', 404)

  const meta = await getDriveItem(driveId, itemId)
  const kind = classify(meta.name)
  if (!kind) throw new FolderImportError(`${meta.name} isn't a supported file type`, 400)
  if ((meta.size ?? 0) > MAX_BYTES) throw new FolderImportError(`${meta.name} is over the 100 MB limit`, 400)

  const res = await fetchSharePointItemContent(driveId, itemId)
  if (!res.ok) throw new FolderImportError(`Couldn't download ${meta.name} (${res.status})`, 502)
  const bytes = new Uint8Array(await res.arrayBuffer())

  const mime = guessMime(meta.name, meta.file?.mimeType ?? null)
  const isPublic = kind === 'media' || opts.documents === 'public'
  const bucket = isPublic ? 'proposal-assets' : 'lead-files'
  const safe = meta.name.replace(/[^\w.\- ]+/g, '_').replace(/ /g, '_')
  const path = isPublic
    ? `${proposalId}/${crypto.randomUUID()}-${safe}`
    : `${leadId}/proposal-pages/${proposalId}/${crypto.randomUUID()}-${safe}`

  const { error: upErr } = await admin.storage.from(bucket).upload(path, bytes, { contentType: mime ?? undefined })
  if (upErr) throw new FolderImportError(`Couldn't store ${meta.name}: ${upErr.message}`, 500)

  const { data, error } = await admin.from('proposal_page_assets').insert({
    page_id: proposalId, bucket, storage_path: path, file_name: meta.name, mime_type: mime,
    size_bytes: bytes.byteLength, source_item_id: itemId,
  }).select(columns).single()
  if (error) {
    await admin.storage.from(bucket).remove([path])
    throw new FolderImportError(error.message, 500)
  }
  return { ...data, url: publicUrl(admin, data.bucket, data.storage_path) }
}

function publicUrl(admin: Admin, bucket: string | null, path: string | null): string | null {
  return (bucket ?? 'proposal-assets') === 'proposal-assets' && path ? admin.storage.from('proposal-assets').getPublicUrl(path).data.publicUrl : null
}
