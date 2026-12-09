import type { TablesInsert } from '@/types/database'
import { fail, ok, permError, trimOrNull, type FixerTool } from './types'

export const DAILY_LOG_TOOLS: FixerTool[] = [
  {
    name: 'list_daily_logs',
    description: 'List daily logs for a job, most recent first.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string' },
        limit:  { type: 'number', description: 'Max logs to return (default 10, max 50)' },
      },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('logs', 'view')) return permError()
      const limit = Math.min(Number(params.limit ?? 10), 50)
      const { data, error } = await db
        .from('daily_logs')
        .select('*')
        .eq('job_id', params.job_id as string)
        .order('log_date', { ascending: false })
        .limit(limit)
      if (error) throw error
      return ok({ logs: data, count: data?.length ?? 0 })
    },
  },
  {
    name: 'create_daily_log',
    description: 'Create a daily log entry for a job.',
    input_schema: {
      type: 'object',
      properties: {
        job_id:           { type: 'string' },
        work_performed:   { type: 'string' },
        log_date:         { type: 'string', description: 'YYYY-MM-DD, defaults to today' },
        weather_summary:  { type: 'string' },
        temperature_high: { type: 'number' },
        temperature_low:  { type: 'number' },
        manpower_count:   { type: 'number' },
        delays:           { type: 'string' },
        safety_notes:     { type: 'string' },
        inspection_notes: { type: 'string' },
        ai_summary:       { type: 'string' },
      },
      required: ['job_id', 'work_performed'],
    },
    scopes: ['agent'],
    async run({ db, user, access }, params) {
      if (!access.can('logs', 'create')) return permError()
      if (!params.job_id || !params.work_performed) return fail('job_id and work_performed required', 400)

      const { data: userRow } = await db
        .from('users')
        .select('full_name')
        .eq('id', user.id)
        .single()

      const { data, error } = await db
        .from('daily_logs')
        .insert({
          job_id: params.job_id,
          log_date: params.log_date ?? new Date().toISOString().slice(0, 10),
          logged_at: new Date().toISOString(),
          author_name: userRow?.full_name || 'Fixer',
          work_performed: String(params.work_performed).trim(),
          weather_summary: trimOrNull(params.weather_summary),
          temperature_high: params.temperature_high ?? null,
          temperature_low: params.temperature_low ?? null,
          manpower_count: params.manpower_count ?? null,
          delays: trimOrNull(params.delays),
          safety_notes: trimOrNull(params.safety_notes),
          inspection_notes: trimOrNull(params.inspection_notes),
          ai_summary: trimOrNull(params.ai_summary),
          created_by: user.id,
        } as TablesInsert<'daily_logs'>)
        .select()
        .single()
      if (error) throw error
      return ok({ log: data, message: 'Daily log created' })
    },
  },
]
