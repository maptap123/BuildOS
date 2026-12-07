import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { officeUser, pageById } from '@/lib/customerPages/auth'
import { MEDIA_BUCKET } from '@/lib/customerPages/server'

// Upload a photo for an Update. Stored privately; the Homeowner only ever gets it through
// their Customer Page link, and only once it is on a shown Update.

type Params = { params: Promise<{ id: string }> }

const MAX_BYTES = 15 * 1024 * 1024
// Photos only: never SVG, which can carry script and would be served from our own domain.
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'])

export async function POST(request: Request, { params }: Params) {
  const g = await officeUser('can_edit')
  if ('error' in g) return g.error
  const { id } = await params
  const page = await pageById(g.admin, id)
  if (!page) return NextResponse.json({ error: 'Customer Page not found' }, { status: 404 })

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'No photo received' }, { status: 400 })
  if (!ALLOWED.has(file.type)) return NextResponse.json({ error: 'Only photos can be added to an update.' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'That photo is too large (15 MB max).' }, { status: 400 })

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg'
  const path = `${page.id}/${randomUUID()}.${ext}`
  const { error } = await g.admin.storage.from(MEDIA_BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ storage_path: path })
}
