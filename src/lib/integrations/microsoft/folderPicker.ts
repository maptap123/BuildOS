// Shared by the job and lead "link a folder" endpoints: browse, search, and normalise folders.

import type { createAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/types/database'
import {
  searchSharePointDriveItems,
  listSharePointFolderChildren,
  getSiteRootFolder,
  getFolderByPath,
  type SPDriveItem,
} from './sharepointReadOnlyClient'

type Admin = ReturnType<typeof createAdminClient>

/** Graph search hits don't always carry the folder facet, so fall back to "no file facet and no extension". */
export function isFolderLike(r: SPDriveItem) {
  if (r.folder) return true
  if (r.file) return false
  return !/\.[A-Za-z0-9]{1,6}$/.test(r.name)
}

export function toFolder(item: SPDriveItem) {
  const parent = item.parentReference?.path ?? ''
  return {
    id: item.id,
    name: item.name,
    web_url: item.webUrl,
    path: (parent ? `${parent}/${item.name}` : item.name).replace(/^\/drives\/[^/]+\/root:\/?/, ''),
    drive_id: item.parentReference?.driveId ?? null,
  }
}

export class PickerInputError extends Error {}

/** ?browse=root or ?browse={driveId}!{itemId} → that folder's subfolders. */
export async function browseFolders(admin: Admin, browse: string, nameParam: string | null) {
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
    if (!/^[A-Za-z0-9!_\-=.$]+$/.test(browse) || !browse.includes('!')) throw new PickerInputError('Invalid folder')
    const sep = browse.lastIndexOf('!')
    driveId = browse.slice(0, sep); folderId = browse.slice(sep + 1)
    name = nameParam ?? ''
  }
  if (!driveId) throw new Error('Could not determine the document library.')
  const kids = await listSharePointFolderChildren(driveId, folderId, true)
  const folders = kids
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map(k => ({ ...toFolder(k), composite: `${driveId}!${k.id}` }))
  return { current: { composite: `${driveId}!${folderId}`, name }, folders }
}

/** Folder search: punctuation-normalised, per-word queries, ranked by how many words match. */
export async function searchFolders(q: string) {
  // Graph search treats "-" as NOT and punctuation as noise, so normalize to plain words.
  const words = q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w.length >= 2)
  if (!words.length) return []
  const queries = Array.from(new Set([words.join(' '), ...words.filter(w => w.length >= 3)])).slice(0, 4)

  const settled = await Promise.allSettled(queries.map(s => searchSharePointDriveItems(s, 100)))
  const ok = settled.filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof searchSharePointDriveItems>>> => r.status === 'fulfilled')
  if (!ok.length) {
    const why = settled.find(r => r.status === 'rejected') as PromiseRejectedResult | undefined
    throw new Error(why?.reason instanceof Error ? why.reason.message : 'Search failed')
  }

  const seen = new Map<string, { score: number; folder: ReturnType<typeof toFolder> }>()
  for (const r of ok) for (const h of r.value) {
    if (!isFolderLike(h.resource) || seen.has(h.resource.id)) continue
    const hay = `${h.resource.name} ${h.resource.parentReference?.path ?? ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
    const nameHay = h.resource.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
    const score = words.filter(w => hay.includes(w)).length * 2 + words.filter(w => nameHay.includes(w)).length
    if (score > 0) seen.set(h.resource.id, { score, folder: toFolder(h.resource) })
  }
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, 25).map(x => x.folder)
}

/** Make `item` THE folder for this job: one linked folder at a time. */
export async function linkFolderToJob(admin: Admin, jobId: string, item: SPDriveItem, matchedBy: string) {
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
      matched_by: matchedBy, raw_metadata: item as unknown as NonNullable<Json>,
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
