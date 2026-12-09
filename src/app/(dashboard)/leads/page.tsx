import { redirect } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { LeadsClient } from '@/components/leads'
import { leadProposalTotals } from '@/lib/estimates/leadProposalTotals'
import type { Lead } from '@/types'

export const metadata = { title: 'Leads — BuildOS' }

export default async function LeadsPage() {
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  // Leads carry estimated values and proposal totals, so only Leads viewers (and admins)
  // get them. Job create/edit rights no longer open this page: crew have those and must
  // never see Leads or money (CLEANUP.md "Permission rules").
  if (!access.can('leads', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view leads.
      </div>
    )
  }

  const { data: leads } = await admin
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })

  const proposalTotals = await leadProposalTotals(admin, (leads ?? []).map(l => l.id))
  const leadsWithTotals = (leads ?? []).map(l => ({ ...l, proposal_total: proposalTotals.get(l.id) ?? null }))

  return (
    <LeadsClient
      initialLeads={leadsWithTotals as Lead[]}
      permissions={{
        can_create: access.can('leads', 'create'),
        can_edit:   access.can('leads', 'edit'),
        can_delete: access.can('leads', 'delete'),
      }}
    />
  )
}
