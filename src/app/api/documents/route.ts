import { createClient } from '@/lib/supabase/server'
import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const jobId = searchParams.get('job_id')
  const documentModule = searchParams.get('module')

  const auth = await requireAccess('documents', 'view')
  if ('error' in auth) return auth.error
  const supabase = await createClient()

  let query = supabase.from('documents').select('*, jobs(name)').order('created_at', { ascending: false })
  if (jobId) query = query.eq('job_id', jobId)
  if (documentModule) query = query.eq('module', documentModule)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: Request) {
  const auth = await requireAccess('documents', 'create')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  const {
    job_id,
    module: documentModule,
    related_record_id,
    file_name,
    file_path,
    file_type,
    file_size,
    storage_bucket,
    folder,
  } = body

  if (!documentModule || !file_name || !file_path || !file_type || file_size == null) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const { data, error } = await admin
    .from('documents')
    .insert({
      job_id: job_id ?? null,
      module: documentModule,
      related_record_id: related_record_id ?? null,
      folder: typeof folder === 'string' && folder.trim() ? folder.trim() : null,
      file_name,
      file_path,
      file_type,
      file_size,
      storage_bucket: storage_bucket ?? 'documents',
      uploaded_by: user.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function DELETE(request: Request) {
  const auth = await requireAccess('documents', 'delete')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const { error } = await admin.from('documents').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
