import type { TablesUpdate } from '@/types/database'
import { fail, ok, permError, type FixerTool } from './types'

const SCHEDULE_STATUSES = ['not_started', 'in_progress', 'completed', 'delayed']

export const SCHEDULE_TOOLS: FixerTool[] = [
  {
    name: 'list_schedule',
    description: 'List schedule items (phases/milestones) for a job.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string' },
        status: { type: 'string', enum: SCHEDULE_STATUSES },
      },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('schedule', 'view')) return permError()
      let query = db.from('schedule_items').select('*').eq('job_id', params.job_id as string).order('sort_order').order('start_date')
      if (params.status) query = query.eq('status', params.status as string)
      const { data, error } = await query
      if (error) throw error
      return ok({ items: data, count: data?.length ?? 0 })
    },
  },
  {
    name: 'update_schedule_item',
    description: 'Update a schedule item — dates, status, percent complete, etc.',
    input_schema: {
      type: 'object',
      properties: {
        item_id:          { type: 'string' },
        title:            { type: 'string' },
        description:      { type: 'string' },
        status:           { type: 'string', enum: SCHEDULE_STATUSES },
        start_date:       { type: 'string' },
        end_date:         { type: 'string' },
        sort_order:       { type: 'number' },
        percent_complete: { type: 'number', minimum: 0, maximum: 100 },
        trade:            { type: 'string' },
      },
      required: ['item_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('schedule', 'edit')) return permError()
      if (!params.item_id) return fail('item_id required', 400)
      const allowed = ['title', 'description', 'status', 'start_date', 'end_date', 'sort_order', 'percent_complete', 'trade']
      const updates: Record<string, unknown> = {}
      for (const k of allowed) { if (k in params) updates[k] = params[k] }
      const { data, error } = await db.from('schedule_items').update(updates as TablesUpdate<'schedule_items'>).eq('id', params.item_id as string).select().single()
      if (error) throw error
      return ok({ item: data, message: 'Schedule item updated' })
    },
  },
]
