import { redirect } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { JobFilesPanel } from '@/components/jobs/JobFilesPanel'
import { DocumentsClient } from '@/components/documents'
import type { Document } from '@/types'

export default async function JobDocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ folder?: string }>
}) {
  const { id } = await params
  const { folder } = await searchParams
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  if (!access.can('jobs', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view job documents.
      </div>
    )
  }

  const canViewDocs = access.can('documents', 'view')

  const { data: documents } = canViewDocs
    ? await admin.from('documents').select('*, jobs(name)').eq('job_id', id).order('created_at', { ascending: false })
    : { data: [] }

  return (
    <div className="space-y-8">
      {canViewDocs && (
        <DocumentsClient
          key={folder ?? ''}
          scoped
          jobId={id}
          folder={folder ?? null}
          basePath={`/jobs/${id}/documents`}
          initialDocuments={(documents ?? []) as Document[]}
          permissions={{
            can_create: access.can('documents', 'create'),
            can_edit:   access.can('documents', 'edit'),
            can_delete: access.can('documents', 'delete'),
          }}
        />
      )}
      <div>
        <h2 className="font-display text-base font-semibold text-navy-900 mb-3">OneDrive</h2>
        <JobFilesPanel jobId={id} fullPage />
      </div>
    </div>
  )
}
