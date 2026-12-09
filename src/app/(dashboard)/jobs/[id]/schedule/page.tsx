import { redirect, notFound } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { ScheduleClient } from '@/components/schedule'
import type { ScheduleItem } from '@/types'

export default async function JobSchedulePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  if (!access.can('schedule', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view schedule data.
      </div>
    )
  }

  const [{ data: job }, { data: items }, { data: outlookIntegration }] = await Promise.all([
    admin.from('jobs').select('id').eq('id', id).single(),
    admin
      .from('schedule_items')
      .select('*')
      .eq('job_id', id)
      .order('sort_order')
      .order('start_date'),
    admin
      .from('integration_settings')
      .select('is_connected')
      .eq('service', 'outlook')
      .single(),
  ])

  if (!job) notFound()

  return (
    <ScheduleClient
      jobId={id}
      initialItems={(items ?? []) as ScheduleItem[]}
      permissions={{
        can_create: access.can('schedule', 'create'),
        can_edit: access.can('schedule', 'edit'),
        can_delete: access.can('schedule', 'delete'),
      }}
      outlookConnected={outlookIntegration?.is_connected ?? false}
    />
  )
}
