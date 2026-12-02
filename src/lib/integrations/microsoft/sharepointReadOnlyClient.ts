// Microsoft SharePoint read-only client using Microsoft Graph app-only auth.
// Required env vars:
//   MICROSOFT_TENANT_ID     — Azure AD tenant ID
//   MICROSOFT_CLIENT_ID     — App registration client ID
//   MICROSOFT_CLIENT_SECRET — App registration client secret
//   SHAREPOINT_SITE_URL     — e.g. https://jdcremodeling.sharepoint.com/sites/Documents

import { graphFetch } from './graphClient'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SPDriveItem {
  id: string
  name: string
  webUrl: string
  size?: number
  folder?: { childCount: number }
  file?: { mimeType: string }
  parentReference?: { driveId: string; path: string }
  createdDateTime?: string
  lastModifiedDateTime?: string
}

export interface SPSearchHit {
  hitId: string
  rank: number
  resource: SPDriveItem
}

// ─── Search ───────────────────────────────────────────────────────────────────

/**
 * Search SharePoint drive items by keyword using Microsoft Graph Search API.
 * Uses region 'NAM' as required for tenant location.
 */
export async function searchSharePointDriveItems(
  queryString: string,
  limit = 25
): Promise<SPSearchHit[]> {
  const siteUrl = process.env.SHAREPOINT_SITE_URL
  if (!siteUrl) throw new Error('SHAREPOINT_SITE_URL is not configured')

  const body = {
    requests: [
      {
        entityTypes: ['driveItem'],
        query: { queryString },
        region: 'NAM',
        from: 0,
        size: limit,
        fields: ['id', 'name', 'webUrl', 'parentReference', 'folder', 'createdDateTime', 'lastModifiedDateTime'],
      },
    ],
  }

  const res = await graphFetch('/search/query', {
    method: 'POST',
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`SharePoint search failed (${res.status}): ${text}`)
  }

  const json = await res.json()
  const hitsContainers: Array<{ hits?: SPSearchHit[] }> =
    json?.value?.[0]?.hitsContainers ?? []

  const hits: SPSearchHit[] = []
  for (const container of hitsContainers) {
    if (container.hits) hits.push(...container.hits)
  }
  return hits
}

/**
 * List children of a SharePoint folder by driveId and folderId.
 * Returns only folders by default.
 */
export async function listSharePointFolderChildren(
  driveId: string,
  folderId: string,
  foldersOnly = true
): Promise<SPDriveItem[]> {
  let path = `/drives/${driveId}/items/${folderId}/children`
  if (foldersOnly) path += '?$filter=folder ne null'

  const res = await graphFetch(path)

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`SharePoint folder list failed (${res.status}): ${text}`)
  }

  const json = await res.json()
  return (json?.value ?? []) as SPDriveItem[]
}

/**
 * Resolve a SharePoint folder web URL to a composite drive item ID ({driveId}!{itemId})
 * using the Microsoft Graph /shares/ endpoint. Also returns the children of that folder.
 *
 * Works with any direct SharePoint folder URL stored in jobs.sharepoint_folder_url.
 * Microsoft Graph accepts the u!{base64url(webUrl)} sharing token for direct item URLs.
 */
export async function listSharePointFolderContentsByUrl(
  webUrl: string
): Promise<{ items: SPDriveItem[]; compositeId: string }> {
  const b64 = Buffer.from(webUrl, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
  const token = `u!${b64}`

  const res = await graphFetch(`/shares/${token}/driveItem?$select=id,parentReference`)
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Cannot access SharePoint folder via URL (${res.status}): ${text}`)
  }

  const item = (await res.json()) as SPDriveItem
  const driveId = item.parentReference?.driveId
  if (!driveId) throw new Error('SharePoint response missing driveId — check app permissions')

  const compositeId = `${driveId}!${item.id}`
  const items = await listSharePointFolderContents(compositeId)
  return { items, compositeId }
}

const ITEM_SELECT = 'id,name,webUrl,folder,parentReference'

/** A folder inside a known drive, by path (e.g. "JDC/Jobs"). Returns null if it doesn't exist. */
export async function getFolderByPath(driveId: string, path: string): Promise<SPDriveItem | null> {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  const res = await graphFetch(`/drives/${driveId}/root:/${encoded}?$select=${ITEM_SELECT}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Cannot open ${path} (${res.status}): ${await res.text()}`)
  return (await res.json()) as SPDriveItem
}

/**
 * The root folder of the company document library. Prefers the site named by
 * SHAREPOINT_SITE_URL, trimmed to /sites/<name> so a URL pasted from deeper in the
 * library (…/Shared Documents/Forms/AllItems.aspx) still works.
 */
export async function getSiteRootFolder(): Promise<SPDriveItem> {
  const siteUrl = process.env.SHAREPOINT_SITE_URL
  if (!siteUrl) throw new Error('SHAREPOINT_SITE_URL is not configured')
  const u = new URL(siteUrl.trim())
  const m = u.pathname.match(/^\/(sites|teams)\/[^/]+/i)
  const sitePath = m ? m[0] : ''
  const res = await graphFetch(`/sites/${u.hostname}:${sitePath}:/drive/root?$select=${ITEM_SELECT}`)
  if (!res.ok) throw new Error(`Cannot open the SharePoint site (${res.status}): ${await res.text()}`)
  return (await res.json()) as SPDriveItem
}

/**
 * Resolve any SharePoint / OneDrive folder URL (including "Copy link" sharing URLs)
 * to its drive item. Throws if the URL is not a folder or the app cannot read it.
 */
export async function resolveFolderByUrl(webUrl: string): Promise<SPDriveItem> {
  const b64 = Buffer.from(webUrl, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
  const res = await graphFetch(`/shares/u!${b64}/driveItem?$select=id,name,webUrl,folder,parentReference`)
  if (!res.ok) {
    throw new Error(`Could not open that link (${res.status}). It may be private to someone else's OneDrive, or not a valid link.`)
  }
  const item = (await res.json()) as SPDriveItem
  if (!item.folder) throw new Error('That link is a file, not a folder.')
  if (!item.parentReference?.driveId) throw new Error('Link resolved without a drive ID — check app permissions.')
  return item
}

/**
 * List all files (and optionally folders) in a SharePoint folder, with pagination.
 * Parses a composite driveItemId in the form "{driveId}!{itemId}" as stored in jobs.sharepoint_drive_item_id.
 */
export async function listSharePointFolderContents(
  compositeId: string
): Promise<SPDriveItem[]> {
  // SharePoint driveIds have the form "b!{base64}" which itself contains a "!".
  // Use lastIndexOf so we split at the separator between driveId and itemId,
  // not at the "!" inside the "b!" prefix.
  const sep = compositeId.lastIndexOf('!')
  if (sep === -1) throw new Error('sharepoint_drive_item_id has no driveId (missing "!")')

  const driveId  = compositeId.slice(0, sep)
  const folderId = compositeId.slice(sep + 1)

  const select = 'id,name,webUrl,size,file,folder,parentReference,createdDateTime,lastModifiedDateTime'
  let nextLink: string | null =
    `/drives/${driveId}/items/${folderId}/children?$select=${select}&$top=200`

  const items: SPDriveItem[] = []

  while (nextLink) {
    const res = await graphFetch(nextLink)
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`SharePoint file list failed (${res.status}): ${text}`)
    }
    const json = await res.json()
    items.push(...((json?.value ?? []) as SPDriveItem[]))
    nextLink = json['@odata.nextLink'] ?? null
  }

  return items
}

/** One drive item by composite parts, with the fields needed to compute its path. */
export async function getDriveItem(driveId: string, itemId: string): Promise<SPDriveItem> {
  const res = await graphFetch(`/drives/${driveId}/items/${itemId}?$select=id,name,webUrl,size,file,folder,parentReference,lastModifiedDateTime`)
  if (!res.ok) throw new Error(`SharePoint item lookup failed (${res.status})`)
  return (await res.json()) as SPDriveItem
}

function splitComposite(compositeId: string) {
  const sep = compositeId.lastIndexOf('!')
  if (sep === -1) throw new Error('Folder ID has no driveId (missing "!")')
  return { driveId: compositeId.slice(0, sep), itemId: compositeId.slice(sep + 1) }
}

function fullPathOf(item: SPDriveItem) {
  return `${item.parentReference?.path ?? ''}/${item.name}`
}

/**
 * Lists the linked folder, or one of its subfolders. A subfolder is only allowed if it really sits
 * inside the linked root (checked against SharePoint's own paths), so a caller can't read elsewhere.
 */
export async function listFolderWithinRoot(rootComposite: string, folderId?: string | null): Promise<{ items: SPDriveItem[]; folderId: string }> {
  const root = splitComposite(rootComposite)
  if (!folderId || folderId === root.itemId) {
    return { items: await listSharePointFolderContents(rootComposite), folderId: root.itemId }
  }
  if (!/^[A-Za-z0-9_\-=.$!]+$/.test(folderId)) throw new Error('Invalid folder')
  const [rootItem, target] = await Promise.all([getDriveItem(root.driveId, root.itemId), getDriveItem(root.driveId, folderId)])
  const rootPath = fullPathOf(rootItem)
  const targetPath = fullPathOf(target)
  if (!target.folder || !(targetPath === rootPath || targetPath.startsWith(rootPath + '/'))) {
    throw new Error('That folder is not inside the linked folder')
  }
  return { items: await listSharePointFolderContents(`${root.driveId}!${folderId}`), folderId }
}

/** True if the file really lives somewhere inside the linked root folder. */
export async function isItemInsideRoot(rootComposite: string, itemId: string): Promise<{ ok: boolean; driveId: string }> {
  const root = splitComposite(rootComposite)
  const [rootItem, item] = await Promise.all([getDriveItem(root.driveId, root.itemId), getDriveItem(root.driveId, itemId)])
  const rootPath = fullPathOf(rootItem)
  const parent = item.parentReference?.path ?? ''
  return { ok: !item.folder && (parent === rootPath || parent.startsWith(rootPath + '/')), driveId: root.driveId }
}

/**
 * Fetches a SharePoint file's raw bytes via the Graph /content endpoint.
 * @microsoft.graph.downloadUrl is only available for personal OneDrive, not SharePoint;
 * /content is the correct approach for SharePoint-hosted files.
 * fetch follows the 302 redirect internally and returns the actual file response.
 */
export async function fetchSharePointItemContent(
  driveId: string,
  itemId: string,
  headers?: Record<string, string>
): Promise<Response> {
  return graphFetch(`/drives/${driveId}/items/${itemId}/content`, headers ? { headers } : {})
}
