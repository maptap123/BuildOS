import { publicCustomerPage } from '@/lib/customerPages/public'
import { mediaBytes, mediaHeaders } from '@/lib/customerPages/media'

// A photo or file for the Homeowner: only ones the office has shown on their page.
// ?download=1 saves it instead of opening it.

type Params = { params: Promise<{ token: string; mediaId: string }> }

export async function GET(req: Request, { params }: Params) {
  const { token, mediaId } = await params
  const p = await publicCustomerPage(token)
  if (!p || !p.view.allowsMedia(mediaId)) return new Response('Not found', { status: 404 })
  const m = p.loaded.media.find(x => x.id === mediaId)!
  const file = await mediaBytes(p.admin, m)
  if (!file) return new Response('Not found', { status: 404 })
  const download = new URL(req.url).searchParams.get('download') === '1'
  return new Response(file.bytes, { headers: mediaHeaders(m.file_name, file.type, download) })
}
