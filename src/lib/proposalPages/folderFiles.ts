import { listSharePointFolderContents, type SPDriveItem } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'

export type FolderFileKind = 'media' | 'info'

export interface FolderFile {
  id: string
  name: string
  size: number | null
  mimeType: string | null
  kind: FolderFileKind
  /** Subfolder the file sits in, relative to the linked folder ('' = top level). */
  subfolder: string
}

const MEDIA_EXT = /\.(jpe?g|png|webp|gif|avif|heic|mp4|mov|m4v|webm)$/i
const INFO_EXT = /\.(pdf|docx?|xlsx?|csv|txt|md|rtf|pages|numbers)$/i

// Browsers can't show HEIC; convert-on-import isn't worth it, so those are skipped with the rest.
const BROWSER_MEDIA = /\.(jpe?g|png|webp|gif|avif|mp4|m4v|mov|webm)$/i

/** Photos/videos go on the public page; documents are read by Claude when building it. */
export function classify(name: string): FolderFileKind | null {
  if (MEDIA_EXT.test(name)) return BROWSER_MEDIA.test(name) ? 'media' : null
  if (INFO_EXT.test(name)) return 'info'
  return null
}

export function guessMime(name: string, fallback: string | null): string | null {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]
  const map: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
    mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', pdf: 'application/pdf',
  }
  return (ext && map[ext]) || fallback
}

const MAX_FILES = 400
const MAX_DEPTH = 3

/** Every importable file in the linked folder and its subfolders (a few levels deep). */
export async function listFolderFiles(rootComposite: string): Promise<FolderFile[]> {
  const sep = rootComposite.lastIndexOf('!')
  const driveId = rootComposite.slice(0, sep)
  const out: FolderFile[] = []

  async function walk(composite: string, subfolder: string, depth: number) {
    const items: SPDriveItem[] = await listSharePointFolderContents(composite)
    const folders: SPDriveItem[] = []
    for (const item of items) {
      if (item.folder) { folders.push(item); continue }
      const kind = classify(item.name)
      if (!kind || out.length >= MAX_FILES) continue
      out.push({ id: item.id, name: item.name, size: item.size ?? null, mimeType: guessMime(item.name, item.file?.mimeType ?? null), kind, subfolder })
    }
    if (depth >= MAX_DEPTH) return
    for (const f of folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
      await walk(`${driveId}!${f.id}`, subfolder ? `${subfolder}/${f.name}` : f.name, depth + 1)
    }
  }

  await walk(rootComposite, '', 0)
  return out
}
