import { redirect } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { CustomerPageTab } from '@/components/customerPage/CustomerPageTab'

export const metadata = { title: 'Customer Page — BuildOS' }

// The Job's Customer Page tab: its Lead's page when it came from one, else its own.
// Office only: Customer Pages go with the leads permission, which Crew never have.
export default async function JobCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access } = auth

  if (!access.can('leads', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to see the Customer Page.
      </div>
    )
  }

  return <CustomerPageTab jobId={id} canEdit={access.can('leads', 'edit')} />
}
