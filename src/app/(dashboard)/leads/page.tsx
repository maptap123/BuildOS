import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { LeadsClient } from '@/components/leads'
import { leadProposalTotals } from '@/lib/estimates/leadProposalTotals'
import type { Lead } from '@/types'

export const metadata = { title: 'Leads — BuildOS' }

export default async function LeadsPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()

  const [{ data: leadPerm }, { data: adminPerm }] = await Promise.all([
    admin.from('user_permissions').select('can_view, can_create, can_edit, can_delete').eq('user_id', user.id).eq('module', 'leads').single(),
    admin.from('user_permissions').select('can_manage').eq('user_id', user.id).eq('module', 'admin').single(),
  ])

  // Leads carry estimated values and proposal totals, so only Leads viewers (and admins)
  // get them. Job create/edit rights no longer open this page: crew have those and must
  // never see Leads or money (CLEANUP.md "Permission rules").
  const isAdmin = Boolean(adminPerm?.can_manage)
  const perm = leadPerm

  if (!isAdmin && !leadPerm?.can_view) {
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
        can_create: isAdmin || (perm?.can_create ?? false),
        can_edit:   isAdmin || (perm?.can_edit ?? false),
        can_delete: perm?.can_delete ?? false,
      }}
    />
  )
}
