import { redirect, notFound } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { LogClient } from '@/components/logs'
import { PendingLogCards } from '@/components/logs/PendingLogCards'

export default async function JobLogsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  if (!access.can('logs', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view daily logs.
      </div>
    )
  }

  const [{ data: job }, { data: logs }] = await Promise.all([
    admin
      .from('jobs')
      .select('id')
      .eq('id', id)
      .single(),
    admin
      .from('daily_logs')
      .select('*')
      .eq('job_id', id)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ])

  if (!job) notFound()

  return (
    <>
      <PendingLogCards jobId={id} />
      <LogClient
        jobId={id}
        initialLogs={logs ?? []}
        permissions={{
          can_create: access.can('logs', 'create'),
          can_edit:   access.can('logs', 'edit'),
          can_delete: access.can('logs', 'delete'),
        }}
      />
    </>
  )
}
