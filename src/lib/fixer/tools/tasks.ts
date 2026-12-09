import { notify, getJobNotifyTargets } from '@/lib/notifications'
import type { TablesInsert, TablesUpdate } from '@/types/database'
import { fail, ok, permError, type FixerTool } from './types'

const TASK_STATUSES = ['todo', 'in_progress', 'done', 'blocked']
const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent']

export const TASK_TOOLS: FixerTool[] = [
  {
    name: 'list_tasks',
    description: 'List tasks for a job. Filter by status or priority.',
    input_schema: {
      type: 'object',
      properties: {
        job_id:   { type: 'string' },
        status:   { type: 'string', enum: TASK_STATUSES },
        priority: { type: 'string', enum: TASK_PRIORITIES },
      },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('tasks', 'view')) return permError()
      let query = db.from('tasks').select('*').eq('job_id', params.job_id as string).order('priority', { ascending: false }).order('due_date', { nullsFirst: false })
      if (params.status)   query = query.eq('status', params.status as string)
      if (params.priority) query = query.eq('priority', params.priority as string)
      const { data, error } = await query
      if (error) throw error
      return ok({ tasks: data, count: data?.length ?? 0 })
    },
  },
  {
    name: 'create_task',
    description: 'Create a new task on a job.',
    input_schema: {
      type: 'object',
      properties: {
        job_id:      { type: 'string' },
        title:       { type: 'string' },
        description: { type: 'string' },
        priority:    { type: 'string', enum: TASK_PRIORITIES },
        due_date:    { type: 'string', description: 'ISO date string YYYY-MM-DD' },
      },
      required: ['job_id', 'title'],
    },
    scopes: ['agent'],
    async run({ db, user, access }, params) {
      if (!access.can('tasks', 'create')) return permError()
      if (!params.job_id || !params.title) return fail('job_id and title required', 400)
      const { data, error } = await db.from('tasks').insert({
        job_id: params.job_id,
        title: String(params.title).trim(),
        description: params.description ?? null,
        priority: params.priority ?? 'medium',
        due_date: params.due_date ?? null,
        status: 'todo',
        created_by: user.id,
      } as TablesInsert<'tasks'>).select().single()
      if (error) throw error
      return ok({ task: data, message: 'Task created' })
    },
  },
  {
    name: 'update_task',
    description: 'Update fields on an existing task.',
    input_schema: {
      type: 'object',
      properties: {
        task_id:     { type: 'string' },
        title:       { type: 'string' },
        description: { type: 'string' },
        status:      { type: 'string', enum: TASK_STATUSES },
        priority:    { type: 'string', enum: TASK_PRIORITIES },
        due_date:    { type: 'string' },
        assigned_to: { type: 'string', description: 'User UUID to assign to' },
      },
      required: ['task_id'],
    },
    scopes: ['agent'],
    async run({ db, user, access }, params) {
      if (!access.can('tasks', 'edit')) return permError()
      if (!params.task_id) return fail('task_id required', 400)
      const taskId = params.task_id as string
      const allowed = ['title', 'description', 'status', 'priority', 'due_date', 'assigned_to']
      const updates: Record<string, unknown> = {}
      for (const k of allowed) { if (k in params) updates[k] = params[k] }
      if (updates.status === 'done') { updates.completed_at = new Date().toISOString(); updates.completed_by = user.id }
      const { data: existingTask } = await db.from('tasks').select('job_id, status, assigned_to').eq('id', taskId).single()
      const { data, error } = await db.from('tasks').update(updates as TablesUpdate<'tasks'>).eq('id', taskId).select().single()
      if (error) throw error
      if (existingTask) {
        if ('assigned_to' in updates && updates.assigned_to && updates.assigned_to !== existingTask.assigned_to) {
          await notify({ admin: db, userIds: [updates.assigned_to as string], type: 'task_assigned', title: `You were assigned: ${data.title}`, link: data.job_id ? `/jobs/${data.job_id}/tasks` : '/tasks' })
        }
        if (updates.status === 'blocked' && existingTask.status !== 'blocked' && data.job_id) {
          const targets = await getJobNotifyTargets(data.job_id, db)
          await notify({ admin: db, userIds: targets, type: 'task_blocked', title: `Task blocked: ${data.title}`, link: `/jobs/${data.job_id}/tasks` })
        }
      }
      return ok({ task: data, message: 'Task updated' })
    },
  },
]
