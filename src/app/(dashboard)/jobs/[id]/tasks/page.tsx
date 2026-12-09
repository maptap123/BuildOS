import { redirect, notFound } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { TaskClient } from '@/components/tasks'
import type { Task } from '@/types'

export default async function JobTasksPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { user, access, db: admin } = auth

  if (!access.can('tasks', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view tasks.
      </div>
    )
  }

  const [{ data: job }, { data: tasks }] = await Promise.all([
    admin
      .from('jobs')
      .select('id')
      .eq('id', id)
      .single(),
    admin
      .from('tasks')
      .select('*')
      .eq('job_id', id)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
  ])

  if (!job) notFound()

  return (
    <TaskClient
      jobId={id}
      currentUserId={user.id}
      initialTasks={(tasks ?? []) as Task[]}
      permissions={{
        can_create: access.can('tasks', 'create'),
        can_edit: access.can('tasks', 'edit'),
        can_delete: access.can('tasks', 'delete'),
      }}
    />
  )
}
