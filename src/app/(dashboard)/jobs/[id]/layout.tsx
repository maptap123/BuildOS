import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Pencil } from 'lucide-react'
import { currentAccess } from '@/lib/access/server'
import { JobStatusSelect } from '@/components/jobs'
import { JobContactBar } from '@/components/jobs/JobContactBar'
import { JobHeaderActions } from '@/components/jobs/JobHeaderActions'
import { getJobClientContact } from '@/lib/jobClientContact'
import { JobTrashedNotice } from '@/components/jobs/JobTrashedNotice'
import { trashDaysLeft } from '@/lib/jobs/trash'
import { CopyCustomerLinkButton } from '@/components/customerPage/CopyCustomerLinkButton'
import { JobCustomerPageTabs } from '@/components/customerPage/CustomerPageTabs'
import type { JobStatus } from '@/types'

export default async function JobLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  const [{ data: job }, clientContact] = await Promise.all([
    admin.from('jobs').select('id, job_number, name, status, deleted_at').eq('id', id).single(),
    getJobClientContact(id),
  ])
  const canEdit = access.can('jobs', 'edit')
  // Customer Pages are office-only (the leads permission); Crew never see the tab or the link.
  const canSeeCustomerPage = access.can('leads', 'view')

  if (!job) notFound()

  // Every page under /jobs/[id] goes through here: a job in the trash shows only
  // this notice (with Restore for people who can delete jobs), never its pages.
  if (job.deleted_at) {
    return (
      <JobTrashedNotice
        jobId={job.id}
        jobName={job.name}
        jobNumber={job.job_number}
        daysLeft={trashDaysLeft(job.deleted_at)}
        canRestore={access.can('jobs', 'delete')}
      />
    )
  }

  return (
    <div>
      {/* Mobile back breadcrumb — every job sub-page gets a way out */}
      <Link
        href="/jobs"
        className="md:hidden inline-flex items-center gap-1 text-sm font-semibold text-navy-600 active:text-navy-900 -mt-2 mb-3"
      >
        <ChevronLeft size={16} />
        Home
      </Link>

      <div className="flex flex-wrap items-center gap-3 mb-6 pb-4 border-b border-border">
        <div className="flex-1 min-w-0 basis-full sm:basis-auto">
          <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">
            {job.job_number}
          </p>
          <h2 className="font-display text-xl font-bold text-navy-900 truncate">
            {job.name}
          </h2>
        </div>
        <JobHeaderActions
          phone={clientContact.phone}
          address={clientContact.address}
          cityStateZip={clientContact.cityStateZip}
        />
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <JobStatusSelect
            jobId={job.id}
            initialStatus={job.status as JobStatus}
            canEdit={canEdit}
          />
          {canSeeCustomerPage && <CopyCustomerLinkButton jobId={job.id} />}
          {canEdit && (
            <Link
              href={`/jobs/${job.id}/edit`}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 border border-border rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Pencil size={13} />
              Edit
            </Link>
          )}
        </div>
      </div>

      {/* Call / text / directions, reachable from every tab inside the job */}
      <JobContactBar
        jobNumber={job.job_number}
        jobName={job.name}
        contact={clientContact}
      />

      {canSeeCustomerPage && <JobCustomerPageTabs jobId={job.id} />}

      {children}
    </div>
  )
}
