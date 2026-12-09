import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  // Admin-only action
  const auth = await requireAccess('admin', 'view')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await req.json().catch(() => null)
  const { sharepoint_item_id, visibility } = body ?? {}

  if (!sharepoint_item_id || !['admin_only', 'all'].includes(visibility)) {
    return NextResponse.json(
      { error: 'sharepoint_item_id and visibility ("admin_only" | "all") are required' },
      { status: 400 }
    )
  }

  const { data, error } = await admin
    .from('job_file_permissions')
    .upsert(
      {
        job_id:              id,
        sharepoint_item_id,
        visibility,
        updated_by:          user.id,
      },
      { onConflict: 'job_id,sharepoint_item_id' }
    )
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(data)
}
