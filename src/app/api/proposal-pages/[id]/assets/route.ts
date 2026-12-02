import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import { NextResponse } from 'next/server'

// Photos and videos for a proposal page live in the public `proposal-assets` bucket (the
// page has to show them to customers who aren't logged in). Same two-step upload as lead
// attachments: browser → storage on a one-time signed URL, then register here.

type Params = { params: Promise<{ id: string }> }

const BUCKET = 'proposal-assets'
const MAX_BYTES = 200 * 1024 * 1024

async function authorize() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_edit'))) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { admin }
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params
  const auth = await authorize()
  if (auth.error) return auth.error
  const { admin } = auth

  const body = await request.json().catch(() => ({}))
  const fileName = typeof body.file_name === 'string' ? body.file_name.trim().slice(0, 200) : ''
  if (!fileName) return NextResponse.json({ error: 'Missing file name' }, { status: 400 })

  if (body.step === 'sign') {
    if (Number(body.size_bytes) > MAX_BYTES) {
      return NextResponse.json({ error: `${fileName} is over the 200 MB limit` }, { status: 400 })
    }
    const { data: page } = await admin.from('proposal_pages').select('id').eq('id', id).single()
    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 })

    const safeName = fileName.replace(/[^\w.\- ]+/g, '_').replace(/ /g, '_')
    const path = `${id}/${crypto.randomUUID()}-${safeName}`
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path)
    if (error || !data) return NextResponse.json({ error: error?.message ?? 'Upload failed' }, { status: 500 })
    return NextResponse.json({ path: data.path, token: data.token })
  }

  const path = typeof body.path === 'string' ? body.path : ''
  if (!path.startsWith(`${id}/`)) return NextResponse.json({ error: 'Invalid path' }, { status: 400 })

  const { data, error } = await admin
    .from('proposal_page_assets')
    .insert({
      page_id: id,
      file_name: fileName,
      storage_path: path,
      mime_type: typeof body.mime_type === 'string' ? body.mime_type : null,
      size_bytes: Number.isFinite(Number(body.size_bytes)) ? Number(body.size_bytes) : null,
    })
    .select('id, page_id, storage_path, file_name, mime_type, size_bytes, caption, sort_order')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ...data, url: admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl })
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params
  const auth = await authorize()
  if (auth.error) return auth.error
  const { admin } = auth

  const body = await request.json().catch(() => ({}))
  if (typeof body.asset_id !== 'string' || typeof body.caption !== 'string') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const { error } = await admin
    .from('proposal_page_assets')
    .update({ caption: body.caption.trim().slice(0, 300) || null })
    .eq('id', body.asset_id)
    .eq('page_id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request, { params }: Params) {
  const { id } = await params
  const auth = await authorize()
  if (auth.error) return auth.error
  const { admin } = auth

  const assetId = new URL(request.url).searchParams.get('assetId')
  if (!assetId) return NextResponse.json({ error: 'Missing assetId' }, { status: 400 })
  const { data: asset } = await admin
    .from('proposal_page_assets')
    .select('bucket, storage_path')
    .eq('id', assetId)
    .eq('page_id', id)
    .single()
  if (!asset) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  await admin.storage.from(asset.bucket).remove([asset.storage_path])
  await admin.from('proposal_page_assets').delete().eq('id', assetId)
  return NextResponse.json({ ok: true })
}
