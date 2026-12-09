import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

export async function GET() {
  const auth = await requireAccess()
  if ('error' in auth) return auth.error
  const { db: admin } = auth
  const { data: tags } = await admin
    .from('job_tag_options')
    .select('id, name, sort_order')
    .order('sort_order')
    .order('name')

  return NextResponse.json(tags ?? [])
}

export async function POST(request: Request) {
  const auth = await requireAccess()
  if ('error' in auth) return auth.error
  const { access, db: admin } = auth
  if (!access.can('admin', 'manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json()
  const name = body?.name?.trim()
  if (!name) return NextResponse.json({ error: 'Name required' }, { status: 400 })

  const { data: tag, error } = await admin
    .from('job_tag_options')
    .insert({ name })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(tag, { status: 201 })
}

export async function DELETE(request: Request) {
  const auth = await requireAccess()
  if ('error' in auth) return auth.error
  const { access, db: admin } = auth
  if (!access.can('admin', 'manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })

  const { error } = await admin
    .from('job_tag_options')
    .delete()
    .eq('id', Number(id))

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
