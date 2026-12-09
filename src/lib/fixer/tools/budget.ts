import { CHANGE_ORDER_LIST_COLUMNS } from '@/lib/changeOrders/columns'
import type { TablesInsert } from '@/types/database'
import { fail, ok, permError, type FixerTool } from './types'

export const BUDGET_TOOLS: FixerTool[] = [
  {
    name: 'list_budget',
    description: 'List budget line items for a job.',
    input_schema: {
      type: 'object',
      properties: { job_id: { type: 'string' } },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('budget', 'view')) return permError()
      const { data, error } = await db.from('budget_lines').select('*').eq('job_id', params.job_id as string).order('phase', { nullsFirst: false }).order('cost_code')
      if (error) throw error
      return ok({ lines: data, count: data?.length ?? 0 })
    },
  },
  {
    name: 'get_budget_summary',
    description: 'Get a financial summary for a job: total budget, committed, forecast, actuals, variance, and approved change orders.',
    input_schema: {
      type: 'object',
      properties: { job_id: { type: 'string' } },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('budget', 'view')) return permError()
      const jobId = params.job_id as string
      const [{ data: lines }, { data: actuals }, { data: cos }, { data: job }] = await Promise.all([
        db.from('budget_lines').select('revised_budget, committed_cost, forecast_cost').eq('job_id', jobId),
        db.from('actuals').select('amount, status').eq('job_id', jobId),
        db.from('change_orders').select('amount, type, status').eq('job_id', jobId),
        db.from('jobs').select('contract_amount, estimated_cost').eq('id', jobId).single(),
      ])
      const totalBudget    = (lines ?? []).reduce((s: number, l: {revised_budget: number}) => s + l.revised_budget, 0)
      const totalCommitted = (lines ?? []).reduce((s: number, l: {committed_cost: number}) => s + l.committed_cost, 0)
      const totalForecast  = (lines ?? []).reduce((s: number, l: {forecast_cost: number | null, revised_budget: number}) => s + (l.forecast_cost ?? l.revised_budget), 0)
      const totalActuals   = (actuals ?? []).filter((a: {status: string}) => ['approved','paid'].includes(a.status)).reduce((s: number, a: {amount: number}) => s + a.amount, 0)
      const approvedCOs    = (cos ?? []).filter((co: {status: string}) => co.status === 'approved').reduce((s: number, co: {amount: number, type: string}) => s + (co.type === 'deductive' ? -co.amount : co.amount), 0)
      return ok({
        contract_amount:   job?.contract_amount ?? null,
        revised_contract:  (job?.contract_amount ?? 0) + approvedCOs,
        total_budget:      totalBudget,
        total_committed:   totalCommitted,
        total_forecast:    totalForecast,
        total_actuals:     totalActuals,
        variance:          totalBudget - totalForecast,
        approved_co_total: approvedCOs,
        line_count:        lines?.length ?? 0,
      })
    },
  },
  {
    name: 'list_change_orders',
    description: 'List change orders for a job.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string' },
        status: { type: 'string', enum: ['draft', 'submitted', 'approved', 'rejected'] },
      },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('budget', 'view')) return permError()
      let query = db.from('change_orders').select(CHANGE_ORDER_LIST_COLUMNS).eq('job_id', params.job_id as string).order('co_number')
      if (params.status) query = query.eq('status', params.status as string)
      const { data, error } = await query
      if (error) throw error
      return ok({ change_orders: data, count: data?.length ?? 0 })
    },
  },
  {
    name: 'create_change_order',
    description: 'Create a new change order on a job.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string' },
        title:  { type: 'string' },
        type:   { type: 'string', enum: ['additive', 'deductive', 'neutral'] },
        amount: { type: 'number' },
        reason: { type: 'string' },
      },
      required: ['job_id', 'title', 'type', 'amount'],
    },
    scopes: ['agent'],
    async run({ db, user, access }, params) {
      if (!access.can('budget', 'create')) return permError()
      if (!params.job_id || !params.title) return fail('job_id and title required', 400)
      const jobId = params.job_id as string
      // Auto-number
      const { data: existing } = await db.from('change_orders').select('co_number').eq('job_id', jobId).order('co_number', { ascending: false }).limit(1)
      const lastNum = existing?.[0]?.co_number ? parseInt(existing[0].co_number.replace('CO-', ''), 10) : 0
      const co_number = `CO-${String(lastNum + 1).padStart(3, '0')}`
      const { data, error } = await db.from('change_orders').insert({
        job_id: jobId, co_number, title: String(params.title).trim(),
        type: params.type ?? 'additive', amount: Number(params.amount ?? 0),
        reason: params.reason ?? null, status: 'draft', created_by: user.id,
      } as TablesInsert<'change_orders'>).select().single()
      if (error) throw error
      return ok({ change_order: data, message: `Change order ${co_number} created` })
    },
  },
  {
    name: 'list_actuals',
    description: 'List actual costs/invoices for a job.',
    input_schema: {
      type: 'object',
      properties: {
        job_id:         { type: 'string' },
        budget_line_id: { type: 'string', description: 'Narrow to a specific budget line' },
      },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('budget', 'view')) return permError()
      let query = db.from('actuals').select('*').eq('job_id', params.job_id as string).order('incurred_date', { ascending: false })
      if (params.budget_line_id) query = query.eq('budget_line_id', params.budget_line_id as string)
      const { data, error } = await query
      if (error) throw error
      return ok({ actuals: data, count: data?.length ?? 0 })
    },
  },
]
