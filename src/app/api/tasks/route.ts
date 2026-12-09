import { createClient } from '@/lib/supabase/server'
import { notify, getJobNotifyTargets } from '@/lib/notifications'
import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import type { TablesUpdate } from '@/types/database'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const jobId = searchParams.get('job_id')
  const scope = searchParams.get('scope')

  const auth = await requireAccess('tasks', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth
  const supabase = await createClient()

  // scope=open: open tasks across all active jobs with the job name joined —
  // powers the mobile cross-job "My Tasks" screen
  if (scope === 'open') {
    const { data, error } = await admin
      .from('tasks')
      .select('*, job:jobs!inner(id, name, status)')
      .in('status', ['todo', 'in_progress', 'blocked'])
      .not('jobs.status', 'in', '("archived","closed")')
      .is('jobs.deleted_at', null)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    // To-dos that belong to no job (most come from Meetings).
    const { data: loose, error: looseError } = await admin
      .from('tasks')
      .select('*')
      .is('job_id', null)
      .in('status', ['todo', 'in_progress', 'blocked'])
    if (looseError) return NextResponse.json({ error: looseError.message }, { status: 500 })
    const all = [...(data ?? []), ...(loose ?? []).map(t => ({ ...t, job: null }))]
      .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.created_at.localeCompare(b.created_at))
    return NextResponse.json(all)
  }

  let query = supabase.from('tasks').select('*').order('due_date', { nullsFirst: false }).order('created_at')
  if (jobId) query = query.eq('job_id', jobId)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: Request) {
  const auth = await requireAccess('tasks', 'create')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  const {
    job_id, title, description,
    status = 'todo', priority = 'medium',
    assigned_to,
    due_date, estimated_hours, actual_hours, tags = [], schedule_item_id,
  } = body
  if (!job_id || !title?.trim()) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  const { data, error } = await admin
    .from('tasks')
    .insert({
      job_id,
      title: title.trim(),
      description: description?.trim() || null,
      status,
      priority,
      assigned_to: assigned_to || null,
      due_date: due_date || null,
      estimated_hours: estimated_hours ?? null,
      actual_hours: actual_hours ?? null,
      tags: Array.isArray(tags) ? tags : [],
      schedule_item_id: schedule_item_id ?? null,
      created_by: user.id,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Assigning on creation notifies the same way reassigning later does.
  if (data.assigned_to && data.assigned_to !== user.id) {
    await notify({
      admin,
      userIds: [data.assigned_to],
      type: 'task_assigned',
      title: `You were assigned: ${data.title}`,
      link: `/jobs/${data.job_id}/tasks`,
    })
  }

  return NextResponse.json(data, { status: 201 })
}

export async function PATCH(request: Request) {
  const auth = await requireAccess('tasks', 'edit')
  if ('error' in auth) return auth.error
  const { user, db: admin } = auth

  const body = await request.json()
  const { id, ...rawUpdates } = body
  if (!id) return NextResponse.json({ error: 'Missing task id' }, { status: 400 })

  const allowedKeys = [
    'title', 'description', 'status', 'priority', 'due_date',
    'assigned_to', 'estimated_hours', 'actual_hours', 'tags', 'schedule_item_id',
  ]
  const updates: Record<string, unknown> = {}
  for (const key of allowedKeys) {
    if (key in rawUpdates) updates[key] = rawUpdates[key]
  }

  if (updates.status === 'done') {
    updates.completed_at = new Date().toISOString()
    updates.completed_by = user.id
  } else if (updates.status && updates.status !== 'done') {
    updates.completed_at = null
    updates.completed_by = null
  }


  const { data: existing } = await admin
    .from('tasks')
    .select('job_id, title, status, assigned_to')
    .eq('id', id)
    .single()

  const { data, error } = await admin
    .from('tasks')
    .update(updates as TablesUpdate<'tasks'>)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (existing) {
    if (
      'assigned_to' in updates &&
      updates.assigned_to &&
      updates.assigned_to !== existing.assigned_to
    ) {
      await notify({
        admin,
        userIds: [updates.assigned_to as string],
        type: 'task_assigned',
        title: `You were assigned: ${data.title}`,
        link: data.job_id ? `/jobs/${data.job_id}/tasks` : '/tasks',
      })
    }

    if (updates.status === 'blocked' && existing.status !== 'blocked' && data.job_id) {
      const targets = await getJobNotifyTargets(data.job_id, admin)
      await notify({
        admin,
        userIds: targets,
        type: 'task_blocked',
        title: `Task blocked: ${data.title}`,
        link: `/jobs/${data.job_id}/tasks`,
      })
    }
  }

  return NextResponse.json(data)
}

export async function DELETE(request: Request) {
  const auth = await requireAccess('tasks', 'delete')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const { error } = await admin.from('tasks').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
