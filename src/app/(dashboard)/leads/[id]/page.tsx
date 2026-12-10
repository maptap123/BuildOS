import { redirect, notFound } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { LeadDetailClient } from '@/components/leads'
import { leadProposalTotals } from '@/lib/estimates/leadProposalTotals'
import type { Lead, LeadActivity } from '@/types'

export const metadata = { title: 'Lead Detail — BuildOS' }

export default async function LeadDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams])
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { user, access, db: admin } = auth

  // Same rule as the API: office can do everything (except delete for office-no-delete).
  // Job create/edit rights do not open a Lead: crew have them and never see Leads or money.
  if (!access.can('leads', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view leads.
      </div>
    )
  }

  const [{ data: lead, error: leadErr }, { data: activities }, { data: users }, { count: estimateCount }] = await Promise.all([
    admin.from('leads').select('*').eq('id', id).single(),
    admin
      .from('lead_activities')
      .select('*')
      .eq('lead_id', id)
      .order('created_at', { ascending: true }),
    admin.from('users').select('id, full_name, email').eq('is_active', true).order('full_name'),
    admin.from('estimates').select('id', { count: 'exact', head: true }).eq('lead_id', id),
  ])

  if (leadErr || !lead) notFound()

  const proposalTotals = await leadProposalTotals(admin, [lead.id])

  return (
    <LeadDetailClient
      lead={{ ...lead, proposal_total: proposalTotals.get(lead.id) ?? null } as Lead}
      initialActivities={(activities ?? []) as LeadActivity[]}
      users={(users ?? []).map(u => ({ id: u.id, name: u.full_name || u.email }))}
      currentUserId={user.id}
      tab={tab === 'customer-page' ? 'customer-page' : 'overview'}
      estimateCount={estimateCount ?? 0}
      permissions={{
        can_create: access.can('leads', 'create'),
        can_edit:   access.can('leads', 'edit'),
        can_delete: access.can('leads', 'delete'),
      }}
    />
  )
}
