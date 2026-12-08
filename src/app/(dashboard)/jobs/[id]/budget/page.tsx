import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { BudgetClient } from '@/components/budget'
import { CHANGE_ORDER_LIST_COLUMNS } from '@/lib/changeOrders/columns'

export default async function JobBudgetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { id } = await params
  const { tab } = await searchParams
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()

  const { data: perm } = await admin
    .from('user_permissions')
    .select('can_view, can_create, can_edit, can_delete')
    .eq('user_id', user.id)
    .eq('module', 'budget')
    .single()

  if (!perm?.can_view) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view budget data.
      </div>
    )
  }

  const [{ data: job }, { data: lines }, { data: actuals }, { data: changeOrders }, { data: billing }] = await Promise.all([
    admin
      .from('jobs')
      .select('id, lead_id, contract_amount, estimated_cost, qb_sync_status, qb_last_synced_at, qb_customer_id')
      .eq('id', id)
      .single(),
    admin
      .from('budget_lines')
      .select('*')
      .eq('job_id', id)
      .order('phase', { nullsFirst: false })
      .order('cost_code'),
    admin
      .from('actuals')
      .select('*')
      .eq('job_id', id)
      .order('incurred_date', { ascending: false }),
    admin
      .from('change_orders')
      .select(CHANGE_ORDER_LIST_COLUMNS)
      .eq('job_id', id)
      .order('co_number'),
    // Client invoices/payments mirrored from QuickBooks (read-only)
    admin
      .from('job_billing')
      .select('id, job_id, qb_txn_type, qb_txn_id, doc_number, txn_date, due_date, amount, balance, description, linked_invoice_ids')
      .eq('job_id', id)
      .order('txn_date', { ascending: false }),
  ])

  if (!job) notFound()

  return (
    <BudgetClient
      jobId={id}
      job={job}
      leadId={job.lead_id ?? undefined}
      initialLines={lines ?? []}
      initialActuals={actuals ?? []}
      initialChangeOrders={changeOrders ?? []}
      qbBilling={billing ?? []}
      permissions={{
        can_create: perm.can_create,
        can_edit: perm.can_edit,
        can_delete: perm.can_delete,
      }}
      currentUserId={user.id}
      initialTab={tab}
    />
  )
}
