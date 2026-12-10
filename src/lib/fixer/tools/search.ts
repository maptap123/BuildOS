import { fail, ok, permError, type FixerTool } from './types'
import { searchMeetings } from '@/lib/meetings/search'
import { ilikeAny } from '@/lib/supabase/search'

export const SEARCH_TOOLS: FixerTool[] = [
  {
    name: 'search_across_jobs',
    description: 'Search for something across all jobs, tasks, and schedule items.',
    input_schema: {
      type: 'object',
      properties: {
        query:   { type: 'string', description: 'Search terms' },
        modules: { type: 'array', items: { type: 'string', enum: ['jobs', 'tasks', 'schedule'] }, description: 'Which modules to search (default: all)' },
      },
      required: ['query'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('jobs', 'view')) return permError()
      const q = String(params.query ?? '').trim()
      if (!q) return fail('query required', 400)
      const modules = (params.modules as string[]) ?? ['jobs', 'tasks', 'schedule']
      const results: Record<string, unknown[]> = {}
      if (modules.includes('jobs')) {
        const { data } = await db.from('jobs').select('id, job_number, name, status, client_name').is('deleted_at', null).or(ilikeAny(['name', 'client_name', 'job_number'], q) ?? 'id.is.null').limit(10)
        results.jobs = data ?? []
      }
      if (modules.includes('tasks') && access.can('tasks', 'view')) {
        const { data } = await db.from('tasks').select('id, job_id, title, status, priority').or(ilikeAny(['title', 'description'], q) ?? 'id.is.null').limit(10)
        results.tasks = data ?? []
      }
      if (modules.includes('schedule') && access.can('schedule', 'view')) {
        const { data } = await db.from('schedule_items').select('id, job_id, title, status, start_date, end_date').or(ilikeAny(['title', 'description', 'trade'], q) ?? 'id.is.null').limit(10)
        results.schedule = data ?? []
      }
      return ok({ results, query: q })
    },
  },
  {
    name: 'search_meetings',
    description: 'Search the office’s recorded Meetings (what was said in meetings, not signed records) by words, or list the Meetings about a job_id or lead_id. Use when the other records don’t answer a question. Always say which meeting and its date, and prefer a signed Contract or Change Order if they disagree. Office team only.',
    input_schema: {
      type: 'object',
      properties: {
        query:   { type: 'string', description: 'Words to look for' },
        job_id:  { type: 'string', description: 'Only Meetings about this job' },
        lead_id: { type: 'string', description: 'Only Meetings about this lead' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      // Meetings are for the office team only; crew asking Fixer get nothing from them.
      if (!access.can('meetings', 'view')) return permError()
      try {
        return ok(await searchMeetings(db, params))
      } catch (err) {
        return fail((err as Error).message, 400)
      }
    },
  },
]
