import { redirect } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { DocumentsClient } from '@/components/documents'
import type { Document } from '@/types'

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string; folder?: string }>
}) {
  const { job, folder } = await searchParams
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  if (!access.can('documents', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view documents.
      </div>
    )
  }

  const { data: documents } = await admin
    .from('documents')
    .select('*, jobs(name, deleted_at)')
    .order('created_at', { ascending: false })
  // Files on a job in the trash are hidden with the job (they come back on restore).
  const visibleDocuments = (documents ?? []).filter(
    (d: { jobs: { deleted_at: string | null } | null }) => !d.jobs?.deleted_at,
  )

  const { data: jobs } = await admin
    .from('jobs')
    .select('id, name, job_number')
    .is('deleted_at', null)

  return (
    <DocumentsClient
      key={`${job ?? ''}|${folder ?? ''}`}
      initialDocuments={visibleDocuments as Document[]}
      jobs={jobs ?? []}
      jobId={job ?? null}
      folder={folder ?? null}
      permissions={{
        can_create: access.can('documents', 'create'),
        can_edit:   access.can('documents', 'edit'),
        can_delete: access.can('documents', 'delete'),
      }}
    />
  )
}
