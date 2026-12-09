import { fail, ok, permError, type FixerTool } from './types'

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
        const { data } = await db.from('jobs').select('id, job_number, name, status, client_name').is('deleted_at', null).or(`name.ilike.%${q}%,client_name.ilike.%${q}%,job_number.ilike.%${q}%`).limit(10)
        results.jobs = data ?? []
      }
      if (modules.includes('tasks') && access.can('tasks', 'view')) {
        const { data } = await db.from('tasks').select('id, job_id, title, status, priority').or(`title.ilike.%${q}%,description.ilike.%${q}%`).limit(10)
        results.tasks = data ?? []
      }
      if (modules.includes('schedule') && access.can('schedule', 'view')) {
        const { data } = await db.from('schedule_items').select('id, job_id, title, status, start_date, end_date').or(`title.ilike.%${q}%,description.ilike.%${q}%,trade.ilike.%${q}%`).limit(10)
        results.schedule = data ?? []
      }
      return ok({ results, query: q })
    },
  },
]
