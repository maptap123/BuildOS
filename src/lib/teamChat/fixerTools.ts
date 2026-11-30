/**
 * What Fixer can look up while taking part in a group chat.
 *
 * Lookups only read. The `propose_*` tools save a draft that a person must
 * approve in the chat; they never change business records. Fixer's answer is seen
 * by the whole chat, so a tool is only offered when EVERY member can view what it
 * touches — checked again on each call, in case membership changed mid-answer.
 * Drafting is only offered when someone asked Fixer by name.
 */
import type { Admin } from './server'
import { chatMembers, senderNames } from './server'
import { ACTIONS, saveProposal } from './proposals'
import { UUID, type ProposalAction } from './types'

type Params = Record<string, unknown>

interface ChatTool {
  name: string
  description: string
  /** Permission modules every member needs `can_view` on. */
  needs: string[]
  parameters: Record<string, unknown>
  run: (admin: Admin, chatId: string, params: Params) => Promise<unknown>
}

const str = { type: 'string' }
const uuid = { type: 'string', format: 'uuid' }
const object = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: 'object', additionalProperties: false, properties, required })

/** Strips characters that would change the meaning of a PostgREST filter. */
const term = (value: unknown) => String(value ?? '').replace(/[%_,()"'\\*]/g, ' ').trim().slice(0, 80)
const id = (value: unknown) => {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error('A valid job_id from list_jobs is required')
  return value
}
const day = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback
export const easternDate = (offsetDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(Date.now() + offsetDays * 86_400_000))

function check<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw new Error('Lookup failed')
  return data
}

const TOOLS: ChatTool[] = [
  {
    name: 'search_chat',
    description: 'Search earlier messages in THIS chat by keyword.',
    needs: [],
    parameters: object({ query: str }, ['query']),
    async run(admin, chatId, p) {
      const q = term(p.query)
      if (!q) throw new Error('query required')
      const rows = check(await admin.from('team_chat_messages').select('sender_id,is_fixer,body,created_at')
        .eq('chat_id', chatId).ilike('body', `%${q}%`).order('seq', { ascending: false }).limit(30)) ?? []
      const names = await senderNames(admin, rows)
      return rows.reverse().map(r => ({ from: r.is_fixer ? 'Fixer' : names.get(r.sender_id!) ?? 'Former user', at: r.created_at, text: r.body }))
    },
  },
  {
    name: 'list_jobs',
    description: 'Find jobs by name, client, address or job number. Returns ids, status, client, address, dates.',
    needs: ['jobs'],
    parameters: object({ search: str, status: str }),
    async run(admin, _chat, p) {
      let query = admin.from('jobs')
        .select('id,job_number,name,status,client_name,client_phone,client_email,site_address,city,start_date,target_completion_date,pm:project_manager_id(full_name),super:superintendent_id(full_name)')
        .order('created_at', { ascending: false }).limit(25)
      const q = term(p.search)
      if (q) query = query.or(['name', 'client_name', 'job_number', 'site_address'].map(f => `${f}.ilike.%${q}%`).join(','))
      if (p.status) query = query.eq('status', term(p.status))
      return check(await query)
    },
  },
  {
    name: 'list_schedule',
    description: 'Scheduled work between two dates (YYYY-MM-DD, default today through 14 days out), for one job or all jobs, with who is assigned.',
    needs: ['schedule', 'jobs'],
    parameters: object({ job_id: uuid, from: str, to: str }),
    async run(admin, _chat, p) {
      const from = day(p.from, easternDate())
      const to = day(p.to, easternDate(14))
      let query = admin.from('schedule_items')
        .select('id,title,trade,status,start_date,end_date,percent_complete,assignee:assigned_user_id(full_name),jobs(name),schedule_assignments(contact_name,status)')
        .lte('start_date', to).gte('end_date', from).order('start_date').limit(80)
      if (p.job_id) query = query.eq('job_id', id(p.job_id))
      return { from, to, items: check(await query) }
    },
  },
  {
    name: 'list_tasks',
    description: 'To-dos for one job or all jobs. Open tasks unless a status is given.',
    needs: ['tasks', 'jobs'],
    parameters: object({ job_id: uuid, status: str }),
    async run(admin, _chat, p) {
      let query = admin.from('tasks')
        .select('id,title,status,priority,due_date,completed_at,assignee:assigned_to(full_name),jobs(name)')
        .order('due_date', { nullsFirst: false }).limit(60)
      if (p.job_id) query = query.eq('job_id', id(p.job_id))
      query = p.status ? query.eq('status', term(p.status)) : query.neq('status', 'done')
      return check(await query)
    },
  },
  {
    name: 'list_daily_logs',
    description: 'Recent daily logs (what was done on site), newest first, for one job or all jobs.',
    needs: ['logs', 'jobs'],
    parameters: object({ job_id: uuid }),
    async run(admin, _chat, p) {
      let query = admin.from('daily_logs')
        .select('log_date,author_name,work_performed,delays,inspection_notes,manpower_count,jobs(name)')
        .order('log_date', { ascending: false }).limit(15)
      if (p.job_id) query = query.eq('job_id', id(p.job_id))
      return check(await query)
    },
  },
  {
    name: 'find_contact',
    description: 'Look up a phone number or email for a client contact, vendor, sub or team member by name.',
    needs: ['contacts', 'vendors'],
    parameters: object({ name: str }, ['name']),
    async run(admin, _chat, p) {
      const q = term(p.name)
      if (!q) throw new Error('name required')
      const [contacts, vendors, team] = await Promise.all([
        admin.from('contacts').select('full_name,phone,email,address,city,jobs(name)').ilike('full_name', `%${q}%`).limit(10),
        admin.from('vendors').select('*').ilike('name', `%${q}%`).limit(10),
        admin.from('users').select('full_name,phone,email').eq('is_active', true).ilike('full_name', `%${q}%`).limit(5),
      ])
      return {
        contacts: check(contacts),
        vendors: (check(vendors) ?? []).map(v => ({ name: v.name, contact: v.contact_name, phone: v.phone, email: v.email, trade: v.trade })),
        team: check(team),
      }
    },
  },
  {
    name: 'list_leads',
    description: 'Sales leads by name or status, with their latest activity notes.',
    needs: ['leads'],
    parameters: object({ search: str, status: str }),
    async run(admin, _chat, p) {
      let query = admin.from('leads')
        .select('id,title,client_name,client_phone,status,source,address,updated_at,assignee:assigned_to(full_name),lead_activities(note,kind,created_at)')
        .order('updated_at', { ascending: false }).limit(10)
        .order('created_at', { referencedTable: 'lead_activities', ascending: false })
        .limit(5, { referencedTable: 'lead_activities' })
      const q = term(p.search)
      if (q) query = query.or(['title', 'client_name', 'address'].map(f => `${f}.ilike.%${q}%`).join(','))
      if (p.status) query = query.eq('status', term(p.status))
      return check(await query)
    },
  },
  {
    name: 'get_job_money',
    description: 'Budget totals, approved/paid costs to date, change orders and client billing for one job.',
    needs: ['budget', 'finance', 'jobs'],
    parameters: object({ job_id: uuid }, ['job_id']),
    async run(admin, _chat, p) {
      const jobId = id(p.job_id)
      const [job, lines, actuals, orders, billing] = await Promise.all([
        admin.from('jobs').select('name,contract_amount,estimated_cost').eq('id', jobId).single(),
        admin.from('budget_lines').select('revised_budget,committed_cost').eq('job_id', jobId).limit(1000),
        admin.from('actuals').select('amount,status').eq('job_id', jobId).limit(5000),
        admin.from('change_orders').select('co_number,title,type,status,amount').eq('job_id', jobId).order('co_number'),
        admin.from('job_billing').select('qb_txn_type,doc_number,txn_date,due_date,amount,balance').eq('job_id', jobId).order('txn_date', { ascending: false }).limit(60),
      ])
      const sum = (values: unknown[]) => Math.round(values.reduce<number>((s, v) => s + Number(v ?? 0), 0) * 100) / 100
      const costs = check(actuals) ?? []
      return {
        job: check(job),
        revised_budget: sum((check(lines) ?? []).map(l => l.revised_budget)),
        committed: sum((lines.data ?? []).map(l => l.committed_cost)),
        actual_costs_approved_or_paid: sum(costs.filter(a => ['approved', 'paid'].includes(a.status)).map(a => a.amount)),
        costs_possibly_incomplete: costs.length >= 1000,
        change_orders: check(orders),
        billing_from_quickbooks: check(billing),
      }
    },
  },
  {
    name: 'who_is_clocked_in',
    description: 'Who is on the time clock right now, and on which job.',
    needs: ['time_clock', 'admin'],
    parameters: object({}),
    async run(admin) {
      return check(await admin.from('time_entries')
        .select('clock_in,jobs(name),worker:user_id(full_name)').is('clock_out', null).order('clock_in', { ascending: false }).limit(50))
    },
  },
]

const percent = { type: 'integer', minimum: 0, maximum: 100 }
const oneOf = (...values: string[]) => ({ type: 'string', enum: values })
const DRAFT = 'Drafts a change for a person to approve; nothing changes until they do. '

const PROPOSALS: { name: string; action: ProposalAction; description: string; parameters: Record<string, unknown> }[] = [
  {
    name: 'propose_schedule_change', action: 'update_schedule_item',
    description: DRAFT + 'Move or update an existing schedule item. item_id comes from list_schedule. Giving only start_date keeps the same length. Dates are YYYY-MM-DD. One call per item.',
    parameters: object({ item_id: uuid, start_date: str, end_date: str, title: str, status: oneOf('not_started', 'in_progress', 'blocked', 'completed', 'delayed'), percent_complete: percent, description: str }, ['item_id']),
  },
  {
    name: 'propose_new_schedule_item', action: 'add_schedule_item',
    description: DRAFT + 'Add something to a job’s schedule. job_id comes from list_jobs.',
    parameters: object({ job_id: uuid, title: str, start_date: str, end_date: str, trade: str, type: oneOf('phase', 'milestone'), description: str }, ['job_id', 'title', 'start_date']),
  },
  {
    name: 'propose_new_task', action: 'add_task',
    description: DRAFT + 'Create a to-do on a job. assignee_name is a BuildOS user’s name.',
    parameters: object({ job_id: uuid, title: str, assignee_name: str, due_date: str, priority: oneOf('low', 'medium', 'high', 'urgent'), description: str }, ['job_id', 'title']),
  },
  {
    name: 'propose_task_change', action: 'update_task',
    description: DRAFT + 'Update, reassign or complete an existing to-do. task_id comes from list_tasks.',
    parameters: object({ task_id: uuid, title: str, status: oneOf('todo', 'in_progress', 'blocked', 'done', 'archived'), assignee_name: str, due_date: str, priority: oneOf('low', 'medium', 'high', 'urgent') }, ['task_id']),
  },
  {
    name: 'propose_daily_log', action: 'add_daily_log',
    description: DRAFT + 'Write a daily log entry for a job, using only what the team said happened.',
    parameters: object({ job_id: uuid, log_date: str, work_performed: str, delays: str }, ['job_id', 'log_date', 'work_performed']),
  },
  {
    name: 'propose_lead_note', action: 'add_lead_note',
    description: DRAFT + 'Add a note, call or meeting to a lead’s timeline. lead_id comes from list_leads.',
    parameters: object({ lead_id: uuid, note: str, kind: oneOf('note', 'call', 'text', 'meeting') }, ['lead_id', 'note']),
  },
]

/** What the current members share: whether all can see a module, and whether anyone can approve a change. */
async function chatAccess(admin: Admin, chatId: string) {
  const members = await chatMembers(admin, chatId)
  const rows = members.length
    ? check(await admin.from('user_permissions').select('user_id,module,can_view,can_create,can_edit,can_manage')
        .in('user_id', members.map(m => m.id))) ?? []
    : []
  // Admins (can_manage) can do everything.
  const admins = new Set(rows.filter(r => r.module === 'admin' && r.can_manage).map(r => r.user_id))
  const everyone = (module: string) => members.length > 0 && members.every(m =>
    admins.has(m.id) || rows.some(r => r.user_id === m.id && r.module === module && r.can_view))
  const canDraft = (action: ProposalAction) => {
    const { module, flag } = ACTIONS[action]
    // Finding the record to change needs the job list, except for leads.
    const needs = module === 'leads' ? ['leads'] : [module, 'jobs']
    return needs.every(everyone) && members.some(m =>
      admins.has(m.id) || rows.some(r => r.user_id === m.id && r.module === module && r[flag]))
  }
  return { everyone, canDraft }
}

export interface ChatJobContext {
  chatId: string
  fixerJobId: string
  requestedBy: string | null
  /** Asked by name. Only then may Fixer draft changes. */
  mentioned: boolean
}

export async function chatToolSchemas(admin: Admin, chatId: string, mentioned: boolean) {
  const access = await chatAccess(admin, chatId)
  return [
    ...TOOLS.filter(t => t.needs.every(access.everyone)),
    ...(mentioned ? PROPOSALS.filter(t => access.canDraft(t.action)) : []),
  ].map(({ name, description, parameters }) => ({ name, description, parameters }))
}

export async function runChatTool(admin: Admin, context: ChatJobContext, name: string, params: Params) {
  const lookup = TOOLS.find(t => t.name === name)
  const proposal = PROPOSALS.find(t => t.name === name)
  if (!lookup && !proposal) return { error: 'Unknown tool' }
  const access = await chatAccess(admin, context.chatId)
  if (lookup && !lookup.needs.every(access.everyone)) return { error: 'Not everyone in this chat has access to that information' }
  if (proposal && !context.mentioned) return { error: 'Changes can only be drafted when someone asks Fixer by name' }
  if (proposal && !access.canDraft(proposal.action)) return { error: 'That change isn’t available in this chat because of its members’ permissions' }
  try {
    return { data: lookup ? await lookup.run(admin, context.chatId, params) : await saveProposal(admin, context, proposal!.action, params) }
  } catch (err) {
    return { error: (err as Error).message }
  }
}
