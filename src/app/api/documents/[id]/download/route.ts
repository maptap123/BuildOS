import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAccess('documents', 'view')
    if ('error' in auth) return auth.error
    const { db: admin } = auth

    // Uploaded documents use documents.can_view, matching the Documents pages.
    // job_file_permissions applies separately to SharePoint items, not these rows.
    const { id } = await params
    const { data: document, error: documentError } = await admin
      .from('documents')
      .select('file_path, storage_bucket')
      .eq('id', id)
      .maybeSingle()

    if (documentError) return NextResponse.json({ error: 'Unable to load document' }, { status: 500 })
    if (!document?.file_path || !document.storage_bucket) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 })
    }

    const { data, error } = await admin.storage
      .from(document.storage_bucket)
      .createSignedUrl(document.file_path, 60)

    if (error || !data?.signedUrl) {
      return NextResponse.json({ error: 'Unable to open document' }, { status: 500 })
    }

    const response = NextResponse.redirect(data.signedUrl)
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch {
    return NextResponse.json({ error: 'Unable to open document' }, { status: 500 })
  }
}
