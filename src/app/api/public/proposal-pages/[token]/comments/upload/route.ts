import { createAdminClient } from '@/lib/supabase/admin'
import { getStaffViewer } from '@/lib/proposalPages/staff'
import { NextResponse } from 'next/server'

// A customer attaches a photo to a comment (e.g. "I want the vanity to look like this").
// They hold only the page token, so this is strict: published pages only, images only,
// sniffed by magic bytes (not the client's claimed type), small, and capped per page.
// The browser downsizes photos before sending, which keeps them under Vercel's 4.5 MB body limit.

type Params = { params: Promise<{ token: string }> }

const BUCKET = 'proposal-assets'
const MAX_BYTES = 4 * 1024 * 1024
const MAX_PER_PAGE = 300

function sniff(b: Uint8Array): { ext: string; mime: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' }
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' }
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return { ext: 'gif', mime: 'image/gif' }
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return { ext: 'webp', mime: 'image/webp' }
  }
  return null
}

export async function POST(request: Request, { params }: Params) {
  const { token } = await params
  const admin = createAdminClient()
  const { data: page } = await admin.from('proposal_pages').select('id, status').eq('public_token', token).maybeSingle()
  if (!page) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (page.status !== 'published' && !(await getStaffViewer())) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  let file: File | null = null
  try {
    const form = await request.formData()
    const f = form.get('file')
    if (f instanceof File) file = f
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  if (!file) return NextResponse.json({ error: 'Choose a photo first.' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'That photo is too large (4 MB max).' }, { status: 413 })

  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = sniff(bytes)
  if (!kind) return NextResponse.json({ error: 'Only JPG, PNG, WebP or GIF photos can be attached.' }, { status: 400 })

  const folder = `comments/${page.id}`
  const { data: existing } = await admin.storage.from(BUCKET).list(folder, { limit: MAX_PER_PAGE + 1 })
  if ((existing?.length ?? 0) >= MAX_PER_PAGE) {
    return NextResponse.json({ error: 'This page has reached its photo limit.' }, { status: 429 })
  }

  const path = `${folder}/${crypto.randomUUID()}.${kind.ext}`
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: kind.mime, upsert: false })
  if (error) return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 })

  return NextResponse.json({ path, url: admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl })
}
