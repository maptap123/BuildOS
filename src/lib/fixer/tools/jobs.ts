import { fail, notFoundError, ok, permError, type FixerTool } from './types'
import { ilikeAny } from '@/lib/supabase/search'

const JOB_STATUSES = ['lead', 'estimating', 'scheduled', 'active', 'on_hold', 'completed', 'closed']

export const JOB_TOOLS: FixerTool[] = [
  {
    name: 'list_jobs',
    description: 'List construction jobs. Optionally filter by status or search by name, client, or job number.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: JOB_STATUSES, description: 'Filter by job status' },
        search: { type: 'string', description: 'Search by job name, client name, or job number' },
        limit: { type: 'number', description: 'Maximum jobs to return, default 50, max 500' },
        offset: { type: 'number', description: 'Number of jobs to skip for pagination' },
        page: { type: 'number', description: '1-based page number; ignored when offset is provided' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('jobs', 'view')) return permError()
      const rawLimit = Number(params.limit ?? 50)
      const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 500) : 50
      const rawOffset = params.offset !== undefined
        ? Number(params.offset)
        : params.page !== undefined
          ? (Number(params.page) - 1) * limit
          : 0
      const offset = Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0

      const canSeeBudget = access.can('budget', 'view')
      let query = db
        .from('jobs')
        .select(
          `id, job_number, name, status, client_name, site_address, start_date, target_completion_date${canSeeBudget ? ', contract_amount' : ''}`,
          { count: 'exact' },
        )
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
      if (params.status) query = query.eq('status', params.status as string)
      const searchFilter = ilikeAny(['name', 'client_name', 'job_number'], String(params.search ?? ''))
      if (searchFilter) query = query.or(searchFilter)
      const { data, error, count } = await query.range(offset, offset + limit - 1)
      if (error) throw error
      return ok({
        jobs: data,
        count: data?.length ?? 0,
        total_count: count ?? data?.length ?? 0,
        limit,
        offset,
        has_more: count === null ? false : offset + (data?.length ?? 0) < count,
      })
    },
  },
  {
    name: 'get_job',
    description: 'Get full details for a specific job by ID.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string', description: 'The job UUID' },
      },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('jobs', 'view')) return permError()
      const { data, error } = await db
        .from('jobs')
        .select('*, pm:project_manager_id(full_name), super:superintendent_id(full_name)')
        .eq('id', params.job_id as string)
        .single()
      if (error || !data) return notFoundError('job')
      if (!access.can('budget', 'view')) {
        const { contract_amount: _ca, estimated_cost: _ec, ...rest } = data
        void _ca; void _ec
        return ok(rest)
      }
      return ok(data)
    },
  },
  {
    name: 'update_job_status',
    description: 'Update the status of a job.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string' },
        status: { type: 'string', enum: JOB_STATUSES },
      },
      required: ['job_id', 'status'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('jobs', 'edit')) return permError()
      if (!JOB_STATUSES.includes(params.status as string)) {
        return fail(`Invalid status. Valid values: ${JOB_STATUSES.join(', ')}`, 400)
      }
      const { data, error } = await db.from('jobs').update({ status: params.status as string }).eq('id', params.job_id as string).select().single()
      if (error) throw error
      return ok({ job: data, message: `Job status updated to ${params.status}` })
    },
  },
]
