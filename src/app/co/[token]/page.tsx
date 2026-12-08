import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { XCircle } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { CHANGE_ORDER_SELECT, changeOrderAccess, changeOrderDisplay, customerStatus, type ChangeOrderRow } from '@/lib/changeOrders/server'
import { ChangeOrderSection } from '@/components/changeOrders/ChangeOrderSection'

// A Change Order's own link, from before the Customer Page. When the Change Order is shown on
// the Homeowner's Customer Page, this opens that page instead (one link per project). Otherwise
// it signs the same way: e-sign consent, typed name, drawn signature.

export const metadata: Metadata = {
  title: 'Change order · JDC Remodeling',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-10 max-w-md w-full text-center">
        <XCircle size={56} className="mx-auto mb-4 text-gray-300" />
        <h1 className="text-xl font-semibold text-gray-700 mb-2">This change order isn’t available</h1>
        <p className="text-gray-500 text-sm">The link may have changed. Please call JDC Remodeling at (812) 637-2684.</p>
      </div>
    </div>
  )
}

export default async function ChangeOrderLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!UUID.test(token)) return <NotFound />
  const admin = createAdminClient()
  const { data } = await admin.from('change_orders').select(CHANGE_ORDER_SELECT).eq('client_token', token).maybeSingle()
  const co = data as unknown as ChangeOrderRow | null
  // Drafts, voided and office-rejected Change Orders are never offered.
  if (!co || customerStatus(co) === 'not_offered') return <NotFound />

  // On a Customer Page, the page rules: open it there, or nowhere if it is hidden or the link is off.
  const access = await changeOrderAccess(admin, co.id)
  if (access.pageToken) redirect(`/c/${access.pageToken}#co-${co.id}`)
  if (!access.open) return <NotFound />

  const display = await changeOrderDisplay(admin, co)
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-[#0f2a4a] text-white py-6 px-4">
        <div className="max-w-3xl mx-auto">
          <p className="text-xs font-medium tracking-widest text-[#c9a84c] uppercase mb-1">JDC Remodeling</p>
          <h1 className="text-2xl font-bold leading-snug">Change order {co.co_number}</h1>
        </div>
      </header>
      <main className="flex-1 py-6 px-4">
        <div className="max-w-3xl mx-auto">
          <ChangeOrderSection
            {...display}
            signUrl={`/api/change-orders/client/${token}`}
            pdfUrl={`/api/change-orders/client/${token}/pdf`}
          />
        </div>
      </main>
      <footer className="py-6 text-center text-xs text-gray-500">
        Questions? Call JDC Remodeling at <a href="tel:+18126372684" className="underline">(812) 637-2684</a>.
      </footer>
    </div>
  )
}
