import { currentAccess } from '@/lib/access/server'
import { redirect } from 'next/navigation'
import { VendorsClient } from '@/components/vendors/VendorsClient'
import type { Vendor } from '@/types'

export default async function VendorsPage() {
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  if (!access.can('vendors', 'view') && !access.can('jobs', 'create') && !access.can('jobs', 'edit')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view vendors.
      </div>
    )
  }

  const { data: vendors } = await admin
    .from('vendors')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true })

  return <VendorsClient initialVendors={(vendors ?? []) as Vendor[]} />
}
