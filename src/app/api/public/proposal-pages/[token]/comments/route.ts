import { createAdminClient } from '@/lib/supabase/admin'
import { notify, getAdminUserIds } from '@/lib/notifications'
import { getStaffViewer } from '@/lib/proposalPages/staff'
import { NextResponse } from 'next/server'

// Comments on a proposal page. Customers hold only the page token (no session), so every
// field is length-capped. Team members (logged in) are recognised by their session: their
// replies are tagged, and only they can resolve or delete.

type Params = { params: Promise<{ token: string }> }

const BUCKET = 'proposal-assets'

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}
function num(value: unknown, lo: number, hi: number): number | null {
  const n = Number(value)
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null
}

async function findPage(token: string) {
  const admin = createAdminClient()
  const { data: page } = await admin
    .from('proposal_pages')
    .select('id, name, status, lead_id')
    .eq('public_token', token)
    .maybeSingle()
  if (!page) return { admin, page: null, staff: null }
  const staff = await getStaffViewer()
  // Unpublished pages are only visible to the team.
  if (page.status !== 'published' && !staff) return { admin, page: null, staff: null }
  return { admin, page, staff }
}

export async function GET(_req: Request, { params }: Params) {
  const { token } = await params
  const { admin, page } = await findPage(token)
  if (!page) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data, error } = await admin
    .from('proposal_page_comments')
    .select('id, parent_id, author_name, is_staff, body, anchor_path, anchor_x, anchor_y, page_x, page_y, resolved, created_at, attachments')
    .eq('page_id', page.id)
    .order('created_at', { ascending: true })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const comments = (data ?? []).map(c => ({
    ...c,
    attachments: ((c.attachments as string[] | null) ?? []).map(p => admin.storage.from(BUCKET).getPublicUrl(p).data.publicUrl),
  }))
  return NextResponse.json({ comments })
}

export async function POST(request: Request, { params }: Params) {
  const { token } = await params
  const { admin, page, staff } = await findPage(token)
  if (!page) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  const text = clean(body.body, 2000)
  const authorName = staff ? staff.name : clean(body.author_name, 80)

  // Photos were uploaded separately; accept only paths inside this page's own comment folder.
  const pathRe = new RegExp(`^comments/${page.id}/[0-9a-f-]{36}\\.(jpg|png|gif|webp)$`)
  const attachments = (Array.isArray(body.attachments) ? body.attachments : [])
    .filter((p): p is string => typeof p === 'string' && pathRe.test(p))
    .slice(0, 3)

  if (!text && attachments.length === 0) return NextResponse.json({ error: 'Write a comment first.' }, { status: 400 })
  if (!authorName) return NextResponse.json({ error: 'Please add your name.' }, { status: 400 })

  // A reply inherits its thread; only a root comment carries a position.
  const parentId = clean(body.parent_id, 64) || null
  if (parentId) {
    const { data: parent } = await admin
      .from('proposal_page_comments')
      .select('id, parent_id')
      .eq('id', parentId)
      .eq('page_id', page.id)
      .maybeSingle()
    if (!parent || parent.parent_id) return NextResponse.json({ error: 'Thread not found' }, { status: 404 })
  }

  const anchorPath = clean(body.anchor_path, 500)
  const { error } = await admin.from('proposal_page_comments').insert({
    page_id: page.id,
    parent_id: parentId,
    author_name: authorName,
    is_staff: Boolean(staff),
    body: text,
    attachments,
    anchor_path: parentId || !/^[\d.]*$/.test(anchorPath) ? null : anchorPath,
    anchor_x: parentId ? null : num(body.anchor_x, 0, 1),
    anchor_y: parentId ? null : num(body.anchor_y, 0, 1),
    page_x: parentId ? null : num(body.page_x, 0, 1),
    page_y: parentId ? null : num(body.page_y, 0, 1_000_000),
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Tell the team when a customer comments (staff comments don't ping anyone).
  if (!staff) {
    const { data: lead } = await admin
      .from('leads')
      .select('title, assigned_to, created_by')
      .eq('id', page.lead_id)
      .maybeSingle()
    const targets = [lead?.assigned_to, lead?.created_by].filter((x): x is string => Boolean(x))
    if (targets.length === 0) {
      targets.push(...(await getAdminUserIds(admin)))
    }
    await notify({
      admin,
      userIds: targets,
      type: 'proposal_page_comment',
      title: `${authorName} commented on “${page.name}”`,
      body: (text || '').slice(0, 200) + (attachments.length ? `${text ? ' ' : ''}(+${attachments.length} photo${attachments.length > 1 ? 's' : ''})` : ''),
      link: `/leads/${page.lead_id}`,
    })
  }

  return NextResponse.json({ ok: true })
}

export async function PATCH(request: Request, { params }: Params) {
  const { token } = await params
  const { admin, page, staff } = await findPage(token)
  if (!page || !staff) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const body = await request.json().catch(() => ({}))
  const id = clean(body.id, 64)
  if (!id || typeof body.resolved !== 'boolean') return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const { error } = await admin
    .from('proposal_page_comments')
    .update({ resolved: body.resolved })
    .eq('id', id)
    .eq('page_id', page.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request, { params }: Params) {
  const { token } = await params
  const { admin, page, staff } = await findPage(token)
  if (!page || !staff) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const id = new URL(request.url).searchParams.get('id')
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  // Remove the photos of this comment and (for a thread) its replies along with the rows.
  const { data: doomed } = await admin
    .from('proposal_page_comments')
    .select('attachments')
    .eq('page_id', page.id)
    .or(`id.eq.${id},parent_id.eq.${id}`)
  const files = (doomed ?? []).flatMap(r => (r.attachments as string[] | null) ?? [])
  if (files.length) await admin.storage.from(BUCKET).remove(files)

  const { error } = await admin.from('proposal_page_comments').delete().eq('id', id).eq('page_id', page.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
