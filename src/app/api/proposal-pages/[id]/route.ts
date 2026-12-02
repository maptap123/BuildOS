import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import { NextResponse } from 'next/server'

type Params = { params: Promise<{ id: string }> }

async function authorize() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', 'can_edit'))) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user, admin }
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params
  const auth = await authorize()
  if (auth.error) return auth.error
  const { admin } = auth

  const body = await request.json().catch(() => ({}))
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }

  if (typeof body.name === 'string') {
    const name = body.name.trim().slice(0, 120)
    if (!name) return NextResponse.json({ error: 'Give the page a name.' }, { status: 400 })
    update.name = name
  }
  if (typeof body.brief === 'string') update.brief = body.brief.slice(0, 20000)
  if (typeof body.price_note === 'string') update.price_note = body.price_note.slice(0, 2000)
  if (['none', 'ballpark', 'estimate'].includes(body.price_mode)) update.price_mode = body.price_mode
  if ('estimate_id' in body) update.estimate_id = typeof body.estimate_id === 'string' && body.estimate_id ? body.estimate_id : null

  if (body.status === 'published' || body.status === 'built') {
    const { data: page } = await admin.from('proposal_pages').select('html').eq('id', id).single()
    if (!page?.html) return NextResponse.json({ error: 'This page hasn’t been built yet.' }, { status: 400 })
    update.status = body.status
  }

  const { error } = await admin.from('proposal_pages').update(update).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params
  const auth = await authorize()
  if (auth.error) return auth.error
  const { admin } = auth

  const { data: assets } = await admin.from('proposal_page_assets').select('bucket, storage_path').eq('page_id', id)
  for (const bucket of new Set((assets ?? []).map(a => a.bucket as string))) {
    await admin.storage.from(bucket).remove((assets ?? []).filter(a => a.bucket === bucket).map(a => a.storage_path))
  }

  const { error } = await admin.from('proposal_pages').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
