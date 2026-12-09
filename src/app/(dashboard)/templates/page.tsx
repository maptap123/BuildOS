import { redirect } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { TemplatesClient } from '@/components/templates/TemplatesClient'

export default async function TemplatesPage() {
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access } = auth
  if (!access.can('jobs', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view templates.
      </div>
    )
  }
  const canEdit = access.can('jobs', 'edit')
  return <TemplatesClient canEdit={canEdit} />
}
