import { redirect, notFound } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { ProfitabilityClient } from '@/components/profitability'
import { CHANGE_ORDER_LIST_COLUMNS } from '@/lib/changeOrders/columns'
import type { Actual, BudgetLine, ChangeOrder, Job } from '@/types'

export default async function JobProfitabilityPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { access, db: admin } = auth

  if (!access.can('profitability', 'view') && !access.can('budget', 'view')) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
        You don&apos;t have permission to view profitability data.
      </div>
    )
  }

  const [{ data: job }, linesResult, actualsResult, cosResult] = await Promise.all([
    admin
      .from('jobs')
      .select('id, name, contract_amount, estimated_cost, status')
      .eq('id', id)
      .single(),
    admin.from('budget_lines').select('*').eq('job_id', id),
    admin.from('actuals').select('*').eq('job_id', id),
    admin.from('change_orders').select(CHANGE_ORDER_LIST_COLUMNS).eq('job_id', id),
  ])

  if (!job) notFound()

  return (
    <ProfitabilityClient
      job={job as Pick<Job, 'id' | 'name' | 'status' | 'contract_amount' | 'estimated_cost'>}
      lines={(linesResult.data ?? []) as BudgetLine[]}
      actuals={(actualsResult.data ?? []) as Actual[]}
      changeOrders={(cosResult.data ?? []) as ChangeOrder[]}
    />
  )
}
