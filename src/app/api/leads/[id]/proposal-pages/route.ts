import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import { NextResponse } from 'next/server'

type Params = { params: Promise<{ id: string }> }

async function authorize(action: 'can_view' | 'can_edit') {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const admin = createAdminClient()
  if (!(await hasModulePermOrAdmin(admin, user.id, 'leads', action))) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user, admin }
}

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params
  const auth = await authorize('can_view')
  if (auth.error) return auth.error
  const { admin } = auth

  const { data: pages, error } = await admin
    .from('proposal_pages')
    .select('id, name, brief, price_mode, price_note, estimate_id, status, public_token, view_count, last_viewed_at, created_at, updated_at, html, sharepoint_folder_url, sharepoint_folder_path')
    .eq('lead_id', id)
    .order('sort_order')
    .order('created_at')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const ids = (pages ?? []).map(p => p.id)
  const [{ data: assets }, { data: comments }, { data: estimates }] = await Promise.all([
    ids.length
      ? admin.from('proposal_page_assets').select('id, page_id, bucket, storage_path, file_name, mime_type, size_bytes, caption, sort_order').in('page_id', ids).order('sort_order').order('created_at')
      : Promise.resolve({ data: [] }),
    ids.length
      ? admin.from('proposal_page_comments').select('page_id, parent_id, resolved').in('page_id', ids)
      : Promise.resolve({ data: [] }),
    admin.from('estimates').select('id, title, version, status').eq('lead_id', id).order('version', { ascending: false }),
  ])

  return NextResponse.json({
    estimates: estimates ?? [],
    pages: (pages ?? []).map(({ html, ...p }) => {
      const mine = (comments ?? []).filter(c => c.page_id === p.id && !c.parent_id)
      return {
        ...p,
        has_html: Boolean(html),
        comment_count: mine.length,
        open_comment_count: mine.filter(c => !c.resolved).length,
        assets: (assets ?? [])
          .filter(a => a.page_id === p.id)
          .map(a => ({
            ...a,
            // Info documents (private bucket) have no public URL — the editor lists them by name.
            url: a.bucket === 'proposal-assets' ? admin.storage.from('proposal-assets').getPublicUrl(a.storage_path).data.publicUrl : null,
          })),
      }
    }),
  })
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params
  const auth = await authorize('can_edit')
  if (auth.error) return auth.error
  const { user, admin } = auth

  const body = await request.json().catch(() => ({}))
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : ''
  if (!name) return NextResponse.json({ error: 'Give the page a name.' }, { status: 400 })

  const priceMode = ['none', 'ballpark', 'estimate'].includes(body.price_mode) ? body.price_mode : 'none'
  const { data, error } = await admin
    .from('proposal_pages')
    .insert({
      lead_id: id,
      name,
      brief: typeof body.brief === 'string' ? body.brief.slice(0, 20000) : null,
      price_mode: priceMode,
      price_note: typeof body.price_note === 'string' ? body.price_note.slice(0, 2000) : null,
      estimate_id: priceMode === 'estimate' && typeof body.estimate_id === 'string' && body.estimate_id ? body.estimate_id : null,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
