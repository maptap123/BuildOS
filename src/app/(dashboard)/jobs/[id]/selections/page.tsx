import { redirect, notFound } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { loadSelectionsBoard } from '@/lib/selections/board'
import { SelectionsClient } from '@/components/selections'

export default async function JobSelectionsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { user, access, db: admin } = auth

  // Selections has its own permission module; Edit also covers delete.
  const canView = access.can('selections', 'view')
  const canCreate = access.can('selections', 'create')
  const canEdit = access.can('selections', 'edit')
  const canDelete = access.can('selections', 'delete')
  const canSeeCost = access.seesMoney
  const { data: job } = await admin.from('jobs').select('id').eq('id', id).single()

  if (!canView) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view selections.
      </div>
    )
  }
  if (!job) notFound()

  const board = await loadSelectionsBoard(admin, id, user.id, { includeCost: canSeeCost })

  return (
    <SelectionsClient
      jobId={id}
      initialBoard={board}
      permissions={{ can_create: canCreate, can_edit: canEdit, can_delete: canDelete, can_see_cost: canSeeCost }}
    />
  )
}
