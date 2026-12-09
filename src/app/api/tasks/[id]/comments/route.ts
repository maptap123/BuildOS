import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params
  const auth = await requireAccess('tasks', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { data, error } = await admin
    .from('task_comments')
    .select('*, author:created_by(full_name, email)')
    .eq('task_id', taskId)
    .order('created_at', { ascending: true })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params
  const auth = await requireAccess('tasks', 'create')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const { body: commentBody } = await request.json()
  if (!commentBody?.trim()) {
    return NextResponse.json({ error: 'Comment body is required' }, { status: 400 })
  }

  // Verify task exists and get job_id
  const { data: task } = await admin
    .from('tasks')
    .select('job_id')
    .eq('id', taskId)
    .single()

  if (!task) return NextResponse.json({ error: 'Task not found' }, { status: 404 })

  const { data, error } = await admin
    .from('task_comments')
    .insert({
      task_id: taskId,
      job_id: task.job_id,
      body: commentBody.trim(),
      created_by: user.id,
    })
    .select('*, author:created_by(full_name, email)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params
  const auth = await requireAccess()
  if ('error' in auth) return auth.error
  const { user, access, db: admin } = auth

  const { searchParams } = new URL(request.url)
  const commentId = searchParams.get('comment_id')
  if (!commentId) return NextResponse.json({ error: 'comment_id required' }, { status: 400 })


  // Only allow deleting own comments (or admin)
  const { data: comment } = await admin
    .from('task_comments')
    .select('created_by')
    .eq('id', commentId)
    .eq('task_id', taskId)
    .single()

  if (!comment) return NextResponse.json({ error: 'Comment not found' }, { status: 404 })

  if (comment.created_by !== user.id && !access.isOffice) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { error } = await admin.from('task_comments').delete().eq('id', commentId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
