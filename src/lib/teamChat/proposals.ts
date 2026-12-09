/**
 * Changes Fixer drafts in a group chat
 * ====================================
 * Fixer never writes. It drafts a change, the chat shows it as a card, and a
 * member with the right permission approves it. BuildOS then applies exactly the
 * stored fields — the model is not involved after drafting, and the card's wording
 * is built here from the database, so what is approved is what happens.
 */
import { notify, getJobNotifyTargets } from '@/lib/notifications'
import { senderNames, type Admin } from './server'
import { UUID, type ChatProposal, type ProposalAction, type ProposalStatus } from './types'
import type { Tables, TablesInsert, TablesUpdate } from '@/types/database'

type Params = Record<string, unknown>
type Flag = 'can_create' | 'can_edit'

export const ACTIONS: Record<ProposalAction, { module: string; flag: Flag }> = {
  update_schedule_item: { module: 'schedule', flag: 'can_edit' },
  add_schedule_item:    { module: 'schedule', flag: 'can_create' },
  add_task:             { module: 'tasks',    flag: 'can_create' },
  update_task:          { module: 'tasks',    flag: 'can_edit' },
  add_daily_log:        { module: 'logs',     flag: 'can_create' },
  add_lead_note:        { module: 'leads',    flag: 'can_create' },
}

const MAX_PER_REPLY = 15
const SCHEDULE_STATUS = ['not_started', 'in_progress', 'blocked', 'completed', 'delayed']
const TASK_STATUS = ['todo', 'in_progress', 'blocked', 'done', 'archived']
const PRIORITY = ['low', 'medium', 'high', 'urgent']

export interface Draft {
  record_id: string | null
  payload: Params
  expected_updated_at: string | null
  title: string
  lines: string[]
}

const label = (value: string) => value.replace(/_/g, ' ')

const dateText = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const range = (start: string, end: string) => start === end ? dateText(start) : `${dateText(start)} – ${dateText(end)}`

function text(value: unknown, name: string, max: number, required = false): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) throw new Error(`${name} is required`)
    return undefined
  }
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`${name} must be text up to ${max} characters`)
  return value.trim()
}

function date(value: unknown, name: string, required = false): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) throw new Error(`${name} is required (YYYY-MM-DD)`)
    return undefined
  }
  const ok = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().startsWith(value)
  if (!ok) throw new Error(`${name} must be a real date as YYYY-MM-DD`)
  return value as string
}

function choice(value: unknown, name: string, allowed: string[]): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (!allowed.includes(value as string)) throw new Error(`${name} must be one of: ${allowed.join(', ')}`)
  return value as string
}

function recordId(value: unknown, name: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error(`A valid ${name} from a lookup tool is required`)
  return value
}

const addDays = (iso: string, days: number) => new Date(Date.parse(iso + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000)

async function jobName(admin: Admin, jobId: string): Promise<string> {
  const { data } = await admin.from('jobs').select('name').eq('id', jobId).maybeSingle()
  if (!data) throw new Error('Job not found')
  return data.name as string
}

async function person(admin: Admin, name: unknown): Promise<{ id: string; full_name: string } | undefined> {
  const wanted = text(name, 'assignee_name', 80)?.toLowerCase()
  if (!wanted) return undefined
  const { data } = await admin.from('users').select('id,full_name').eq('is_active', true)
  const users = (data ?? []).filter(u => u.full_name) as { id: string; full_name: string }[]
  const exact = users.filter(u => u.full_name.toLowerCase() === wanted)
  const matches = exact.length ? exact : users.filter(u => u.full_name.toLowerCase().split(/\s+/).includes(wanted))
  if (matches.length !== 1) throw new Error(matches.length ? 'More than one person matches that name; ask which one' : 'No active BuildOS user has that name')
  return matches[0]
}

export async function draftProposal(admin: Admin, action: ProposalAction, p: Params): Promise<Draft> {
  switch (action) {
    case 'update_schedule_item': {
      const id = recordId(p.item_id, 'item_id')
      const { data: item } = await admin.from('schedule_items')
        .select('id,title,start_date,end_date,status,percent_complete,description,updated_at,jobs(name)').eq('id', id).maybeSingle()
      if (!item) throw new Error('Schedule item not found')
      let start = date(p.start_date, 'start_date')
      let end = date(p.end_date, 'end_date')
      // Moving only the start keeps the length of the item.
      if (start && !end) end = addDays(start, daysBetween(item.start_date, item.end_date))
      start ??= item.start_date as string
      end ??= item.end_date as string
      if (end < start) throw new Error('end_date cannot be before start_date')

      const payload: Params = {}
      const lines: string[] = []
      const moved = start !== item.start_date || end !== item.end_date
      if (moved) {
        Object.assign(payload, { start_date: start, end_date: end })
        lines.push(`Dates: ${range(item.start_date, item.end_date)} → ${range(start, end)}`)
      }
      const title = text(p.title, 'title', 200)
      if (title && title !== item.title) { payload.title = title; lines.push(`Name: ${item.title} → ${title}`) }
      const status = choice(p.status, 'status', SCHEDULE_STATUS)
      if (status && status !== item.status) { payload.status = status; lines.push(`Status: ${label(item.status)} → ${label(status)}`) }
      if (p.percent_complete !== undefined && p.percent_complete !== null) {
        const pct = Number(p.percent_complete)
        if (!Number.isInteger(pct) || pct < 0 || pct > 100) throw new Error('percent_complete must be a whole number 0–100')
        if (pct !== item.percent_complete) { payload.percent_complete = pct; lines.push(`Complete: ${item.percent_complete}% → ${pct}%`) }
      }
      const description = text(p.description, 'description', 2000)
      if (description && description !== item.description) { payload.description = description; lines.push(`Description: ${description}`) }
      if (lines.length === 0) throw new Error('Nothing would change — the item already looks like that')

      if (moved) {
        const [{ data: invites }, { count: dependents }] = await Promise.all([
          admin.from('schedule_assignments').select('contact_name,status').eq('schedule_item_id', id).in('status', ['sent', 'confirmed']),
          admin.from('schedule_item_predecessors').select('id', { count: 'exact', head: true }).eq('predecessor_id', id),
        ])
        if (invites?.length) {
          lines.push(`⚠ Not texted automatically: ${invites.map(i => `${i.contact_name ?? 'someone'} (${i.status === 'sent' ? 'invited' : 'confirmed'} for the old dates)`).join(', ')}`)
        }
        if (dependents) lines.push(`⚠ ${dependents} item${dependents === 1 ? ' that follows' : 's that follow'} this will not move`)
      }
      const job = (item.jobs as unknown as { name: string } | null)?.name ?? 'Unknown job'
      return { record_id: id, payload, expected_updated_at: item.updated_at, title: `Change “${item.title}” · ${job}`, lines }
    }

    case 'add_schedule_item': {
      const jobId = recordId(p.job_id, 'job_id')
      const job = await jobName(admin, jobId)
      const title = text(p.title, 'title', 200, true)!
      const start = date(p.start_date, 'start_date', true)!
      const end = date(p.end_date, 'end_date') ?? start
      if (end < start) throw new Error('end_date cannot be before start_date')
      const trade = text(p.trade, 'trade', 80)
      const description = text(p.description, 'description', 2000)
      const type = choice(p.type, 'type', ['phase', 'milestone']) ?? 'phase'
      return {
        record_id: null, expected_updated_at: null,
        payload: { job_id: jobId, title, start_date: start, end_date: end, type, trade: trade ?? null, description: description ?? null },
        title: `Add to schedule · ${job}`,
        lines: [title, range(start, end), ...(trade ? [`Trade: ${trade}`] : []), ...(description ? [description] : [])],
      }
    }

    case 'add_task': {
      const jobId = recordId(p.job_id, 'job_id')
      const job = await jobName(admin, jobId)
      const title = text(p.title, 'title', 200, true)!
      const due = date(p.due_date, 'due_date')
      const priority = choice(p.priority, 'priority', PRIORITY) ?? 'medium'
      const description = text(p.description, 'description', 2000)
      const assignee = await person(admin, p.assignee_name)
      return {
        record_id: null, expected_updated_at: null,
        payload: { job_id: jobId, title, due_date: due ?? null, priority, description: description ?? null, assigned_to: assignee?.id ?? null },
        title: `New to-do · ${job}`,
        lines: [title, `Assigned to: ${assignee?.full_name ?? 'nobody'}`, `Due: ${due ? dateText(due) : 'no date'}`,
          ...(priority !== 'medium' ? [`Priority: ${priority}`] : []), ...(description ? [description] : [])],
      }
    }

    case 'update_task': {
      const id = recordId(p.task_id, 'task_id')
      const { data: task } = await admin.from('tasks')
        .select('id,title,status,priority,due_date,assigned_to,updated_at,jobs(name),assignee:assigned_to(full_name)').eq('id', id).maybeSingle()
      if (!task) throw new Error('Task not found')
      const payload: Params = {}
      const lines: string[] = []
      const title = text(p.title, 'title', 200)
      if (title && title !== task.title) { payload.title = title; lines.push(`Name: ${task.title} → ${title}`) }
      const status = choice(p.status, 'status', TASK_STATUS)
      if (status && status !== task.status) { payload.status = status; lines.push(`Status: ${label(task.status)} → ${label(status)}`) }
      const priority = choice(p.priority, 'priority', PRIORITY)
      if (priority && priority !== task.priority) { payload.priority = priority; lines.push(`Priority: ${task.priority} → ${priority}`) }
      const due = date(p.due_date, 'due_date')
      if (due && due !== task.due_date) { payload.due_date = due; lines.push(`Due: ${task.due_date ? dateText(task.due_date) : 'no date'} → ${dateText(due)}`) }
      const assignee = await person(admin, p.assignee_name)
      if (assignee && assignee.id !== task.assigned_to) {
        payload.assigned_to = assignee.id
        lines.push(`Assigned to: ${(task.assignee as unknown as { full_name: string } | null)?.full_name ?? 'nobody'} → ${assignee.full_name}`)
      }
      if (lines.length === 0) throw new Error('Nothing would change — the task already looks like that')
      const job = (task.jobs as unknown as { name: string } | null)?.name ?? 'Unknown job'
      return { record_id: id, payload, expected_updated_at: task.updated_at, title: `Change to-do “${task.title}” · ${job}`, lines }
    }

    case 'add_daily_log': {
      const jobId = recordId(p.job_id, 'job_id')
      const job = await jobName(admin, jobId)
      const work = text(p.work_performed, 'work_performed', 4000, true)!
      const logDate = date(p.log_date, 'log_date', true)!
      const delays = text(p.delays, 'delays', 2000)
      return {
        record_id: null, expected_updated_at: null,
        payload: { job_id: jobId, log_date: logDate, work_performed: work, delays: delays ?? null },
        title: `Daily log · ${job}`,
        lines: [dateText(logDate), work, ...(delays ? [`Delays: ${delays}`] : [])],
      }
    }

    case 'add_lead_note': {
      const leadId = recordId(p.lead_id, 'lead_id')
      const { data: lead } = await admin.from('leads').select('title').eq('id', leadId).maybeSingle()
      if (!lead) throw new Error('Lead not found')
      const note = text(p.note, 'note', 4000, true)!
      const kind = choice(p.kind, 'kind', ['note', 'call', 'text', 'meeting']) ?? 'note'
      return {
        record_id: null, expected_updated_at: null,
        payload: { lead_id: leadId, note, kind },
        title: `Lead ${kind} · ${lead.title}`,
        lines: [note],
      }
    }
  }
}

/** Stores a draft against the Fixer job; the card appears once Fixer's reply posts. */
export async function saveProposal(
  admin: Admin,
  context: { chatId: string; fixerJobId: string; requestedBy: string | null },
  action: ProposalAction,
  params: Params,
) {
  const draft = await draftProposal(admin, action, params)
  const { data: existing, error: readError } = await admin.from('team_chat_proposals')
    .select('id,action,payload,record_id').eq('fixer_job_id', context.fixerJobId)
  if (readError) throw new Error('Could not save the change')
  // A retried or corrected tool call replaces its earlier draft instead of stacking cards.
  const replaced = (existing ?? []).filter(e => e.action === action && (draft.record_id
    ? e.record_id === draft.record_id
    : sameValues(e.payload as Params, draft.payload)))
  if ((existing?.length ?? 0) - replaced.length >= MAX_PER_REPLY) throw new Error(`No more than ${MAX_PER_REPLY} changes in one reply`)
  if (replaced.length) await admin.from('team_chat_proposals').delete().in('id', replaced.map(r => r.id))

  const { error } = await admin.from('team_chat_proposals').insert({
    chat_id: context.chatId, fixer_job_id: context.fixerJobId, requested_by: context.requestedBy, action, ...draft,
  } as TablesInsert<'team_chat_proposals'>)
  if (error) throw new Error('Could not save the change')
  return {
    waiting_for_approval: true,
    card: { title: draft.title, lines: draft.lines },
    note: 'Nothing has changed yet. A card in the chat lets a team member approve it.',
  }
}

const sameValues = (a: Params, b: Params) =>
  Object.keys(b).length === Object.keys(a).length && Object.keys(b).every(k => a[k] === b[k])

export interface ProposalRow {
  id: string
  chat_id: string
  action: ProposalAction
  record_id: string | null
  payload: Params
  expected_updated_at: string | null
  requested_by: string | null
  status: ProposalStatus
  expires_at: string
}

/** Recent cards in a chat, with what this viewer may do with each. */
export async function listProposals(admin: Admin, chatId: string, viewerId: string): Promise<ChatProposal[]> {
  const [{ data, error }, { data: perms }] = await Promise.all([
    admin.from('team_chat_proposals')
      .select('id,message_id,action,title,lines,status,requested_by,decided_by,error,expires_at')
      .eq('chat_id', chatId).not('message_id', 'is', null).order('created_at', { ascending: false }).limit(80),
    admin.from('user_permissions').select('module,can_create,can_edit,can_manage').eq('user_id', viewerId),
  ])
  if (error) throw error
  const isAdmin = !!perms?.some(p => p.module === 'admin' && p.can_manage)
  const names = await senderNames(admin, (data ?? []).map(r => ({ sender_id: r.decided_by as string | null })))
  return (data ?? []).reverse().map(r => {
    const need = ACTIONS[r.action as ProposalAction]
    const allowed = isAdmin || !!perms?.some(p => p.module === need.module && p[need.flag])
    const status = r.status === 'pending' && Date.parse(r.expires_at) <= Date.now() ? 'expired' : r.status as ProposalStatus
    return {
      id: r.id, message_id: r.message_id!, title: r.title, lines: r.lines as string[], status,
      decided_by_name: r.decided_by ? names.get(r.decided_by) ?? null : null,
      error: r.error,
      can_approve: status === 'pending' && allowed,
      can_decline: status === 'pending' && (allowed || r.requested_by === viewerId),
    }
  })
}

type InsertTable = 'schedule_items' | 'tasks' | 'daily_logs' | 'lead_activities'
type UpdatedRow<T extends 'schedule_items' | 'tasks'> = T extends 'tasks' ? Tables<'tasks'> : Tables<'schedule_items'>

const STALE = 'This changed after Fixer drafted it, so nothing was applied. Ask Fixer again.'

/** Writes exactly the approved fields. Throws a message fit to show on the card. */
export async function applyProposal(admin: Admin, proposal: ProposalRow, approverId: string): Promise<void> {
  const p = proposal.payload

  /** An insert uses the proposal's id, so a repeated approval can't create a second record. */
  async function insert(table: InsertTable, values: Params) {
    const row = { id: proposal.id, ...values }
    // One explicit call per table keeps the generated types checkable.
    const { error } = await (
      table === 'schedule_items' ? admin.from('schedule_items').insert(row as TablesInsert<'schedule_items'>)
      : table === 'tasks' ? admin.from('tasks').insert(row as TablesInsert<'tasks'>)
      : table === 'daily_logs' ? admin.from('daily_logs').insert(row as TablesInsert<'daily_logs'>)
      : admin.from('lead_activities').insert(row as TablesInsert<'lead_activities'>))
    if (error && error.code !== '23505') {
      console.error('[team-chat proposal]', error)
      throw new Error('BuildOS could not save it')
    }
    return !error
  }

  /** An update only lands if the record is exactly as it was when drafted. */
  async function update<T extends 'schedule_items' | 'tasks'>(table: T, values: Params) {
    const { data, error } = await (table === 'tasks'
      ? admin.from('tasks').update(values as TablesUpdate<'tasks'>)
        .eq('id', proposal.record_id!).eq('updated_at', proposal.expected_updated_at!).select('*')
      : admin.from('schedule_items').update(values as TablesUpdate<'schedule_items'>)
        .eq('id', proposal.record_id!).eq('updated_at', proposal.expected_updated_at!).select('*'))
    if (error) {
      console.error('[team-chat proposal]', error)
      throw new Error('BuildOS could not save it')
    }
    if (!data?.length) throw new Error(STALE)
    return data[0] as UpdatedRow<T>
  }

  switch (proposal.action) {
    case 'update_schedule_item':
      await update('schedule_items', p)
      return
    case 'add_schedule_item':
      await insert('schedule_items', { ...p, created_by: approverId })
      return
    case 'add_task': {
      const created = await insert('tasks', { ...p, status: 'todo', created_by: approverId })
      if (created && p.assigned_to) {
        await notify({ admin, userIds: [p.assigned_to as string], type: 'task_assigned', title: `You were assigned: ${p.title}`, link: `/jobs/${p.job_id}/tasks` })
      }
      return
    }
    case 'update_task': {
      const done = p.status === 'done' ? { completed_at: new Date().toISOString(), completed_by: approverId } : {}
      const task = await update('tasks', { ...p, ...done })
      if (p.assigned_to) {
        await notify({ admin, userIds: [p.assigned_to as string], type: 'task_assigned', title: `You were assigned: ${task.title}`, link: task.job_id ? `/jobs/${task.job_id}/tasks` : '/tasks' })
      }
      if (p.status === 'blocked' && task.job_id) {
        await notify({ admin, userIds: await getJobNotifyTargets(task.job_id, admin), type: 'task_blocked', title: `Task blocked: ${task.title}`, link: `/jobs/${task.job_id}/tasks` })
      }
      return
    }
    case 'add_daily_log': {
      const author = proposal.requested_by ?? approverId
      const { data: user } = await admin.from('users').select('full_name').eq('id', author).maybeSingle()
      await insert('daily_logs', { ...p, logged_at: new Date().toISOString(), author_name: user?.full_name ?? null, created_by: author })
      return
    }
    case 'add_lead_note':
      await insert('lead_activities', { ...p, created_by: proposal.requested_by ?? approverId })
      return
    default:
      throw new Error('Unknown change type')
  }
}
