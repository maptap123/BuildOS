import { publicCustomerPage } from '@/lib/customerPages/public'
import { photoBytes } from '@/lib/customerPages/server'

// An Update photo for the Homeowner: only photos on Updates the office has shown.

type Params = { params: Promise<{ token: string; photoId: string }> }

export async function GET(_req: Request, { params }: Params) {
  const { token, photoId } = await params
  const p = await publicCustomerPage(token)
  if (!p || !p.view.allowsPhoto(photoId)) return new Response('Not found', { status: 404 })
  const photo = p.loaded.photos.find(x => x.id === photoId)!
  const file = await photoBytes(p.admin, photo)
  if (!file) return new Response('Not found', { status: 404 })
  return new Response(file.bytes, {
    headers: { 'Content-Type': file.type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, max-age=3600', 'X-Robots-Tag': 'noindex' },
  })
}
