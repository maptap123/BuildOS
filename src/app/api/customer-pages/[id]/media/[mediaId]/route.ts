import { NextResponse } from 'next/server'
import { officeUser, pageById } from '@/lib/customerPages/auth'
import { loadMedia, mediaBytes, mediaHeaders } from '@/lib/customerPages/media'

// A page photo or file for the office (shown or hidden). ?download=1 saves it instead of opening it.

type Params = { params: Promise<{ id: string; mediaId: string }> }

export async function GET(req: Request, { params }: Params) {
  const g = await officeUser('can_view')
  if ('error' in g) return g.error
  const { id, mediaId } = await params
  const page = await pageById(g.admin, id)
  if (!page) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const m = (await loadMedia(g.admin, page.id)).find(x => x.id === mediaId)
  const file = m ? await mediaBytes(g.admin, m) : null
  if (!m || !file) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const download = new URL(req.url).searchParams.get('download') === '1'
  return new Response(file.bytes, { headers: { ...mediaHeaders(m.file_name, file.type, download), 'Cache-Control': 'private, max-age=300' } })
}
