import { NextResponse } from 'next/server'
import { fetchSharePointItemContent } from './sharepointReadOnlyClient'

/**
 * Types a browser can show safely. Deliberately excludes SVG/HTML/XML: a script-capable file served
 * inline from the app's own origin could run as the signed-in user, so those always download.
 */
const INLINE_TYPES = new Set([
  'application/pdf',
  'image/png', 'image/jpeg', 'image/gif', 'image/webp',
  'video/mp4', 'video/webm',
])

/**
 * Streams a SharePoint file to the browser.
 *  - default / ?download=1: as an attachment (save to disk)
 *  - ?inline=1: shown in the browser when the type is safe to display, otherwise still a download
 * Forwards Range so videos can seek and large files stream in pieces.
 * Callers must already have authorised the user and verified the file belongs to the record.
 */
export async function sharePointFileResponse(req: Request, driveId: string, itemId: string) {
  const wantInline = new URL(req.url).searchParams.get('inline') === '1'
  const range = req.headers.get('range')

  const graphRes = await fetchSharePointItemContent(driveId, itemId, range ? { Range: range } : undefined)
  if (!graphRes.ok && graphRes.status !== 206) {
    return NextResponse.json({ error: `SharePoint fetch failed (${graphRes.status})` }, { status: 502 })
  }

  const contentType = (graphRes.headers.get('content-type') ?? 'application/octet-stream').split(';')[0].trim().toLowerCase()
  const inline = wantInline && INLINE_TYPES.has(contentType)
  const disposition = graphRes.headers.get('content-disposition') ?? 'attachment'

  const headers = new Headers({
    'Content-Type': contentType,
    'Content-Disposition': inline ? disposition.replace(/^\s*attachment/i, 'inline') : disposition.replace(/^\s*inline/i, 'attachment'),
    'Cache-Control': 'private, no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  })
  for (const h of ['content-length', 'content-range']) {
    const v = graphRes.headers.get(h)
    if (v) headers.set(h, v)
  }
  return new NextResponse(graphRes.body, { status: graphRes.status === 206 ? 206 : 200, headers })
}
