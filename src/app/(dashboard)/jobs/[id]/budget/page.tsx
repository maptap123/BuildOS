import { redirect, notFound } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { BudgetClient } from '@/components/budget'
import { CHANGE_ORDER_LIST_COLUMNS } from '@/lib/changeOrders/columns'
import type { Actual, BudgetLine, ChangeOrder, Job, JobBillingRecord } from '@/types'

export default async function JobBudgetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { id } = await params
  const { tab } = await searchParams
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { user, access, db: admin } = auth

  if (!access.can('budget', 'view')) {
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
      job={job as Pick<Job, 'id' | 'qb_customer_id' | 'contract_amount' | 'estimated_cost' | 'qb_last_synced_at' | 'qb_sync_status'>}
      leadId={job.lead_id ?? undefined}
      initialLines={(lines ?? []) as BudgetLine[]}
      initialActuals={(actuals ?? []) as Actual[]}
      initialChangeOrders={(changeOrders ?? []) as ChangeOrder[]}
      qbBilling={(billing ?? []) as JobBillingRecord[]}
      permissions={{
        can_create: access.can('budget', 'create'),
        can_edit: access.can('budget', 'edit'),
        can_delete: access.can('budget', 'delete'),
      }}
      currentUserId={user.id}
      initialTab={tab}
    />
  )
}
