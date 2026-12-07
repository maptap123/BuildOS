import { NextResponse } from 'next/server'
import { officeUser, pageById } from '@/lib/customerPages/auth'
import { photoBytes, type UpdatePhotoRow } from '@/lib/customerPages/server'

// An Update photo for the office panel (shown or hidden).

type Params = { params: Promise<{ id: string; photoId: string }> }

export async function GET(_req: Request, { params }: Params) {
  const g = await officeUser('can_view')
  if ('error' in g) return g.error
  const { id, photoId } = await params
  const page = await pageById(g.admin, id)
  if (!page) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data: photo } = await g.admin.from('customer_page_update_photos')
    .select('id, update_id, source, storage_path, log_photo_id, sort_order, update:update_id!inner ( customer_page_id )')
    .eq('id', photoId).eq('update.customer_page_id', page.id).maybeSingle()
  if (!photo) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const file = await photoBytes(g.admin, photo as unknown as UpdatePhotoRow)
  if (!file) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return new Response(file.bytes, { headers: { 'Content-Type': file.type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, max-age=300' } })
}
