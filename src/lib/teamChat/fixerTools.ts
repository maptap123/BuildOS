/**
 * What Fixer can look up while taking part in a group chat.
 *
 * Read-only by construction: nothing here writes. Fixer's answer is seen by the
 * whole chat, so a tool is only offered when EVERY member has the permission it
 * needs — checked again on each call, in case membership changed mid-answer.
 */
import type { Admin } from './server'
import { chatMembers, senderNames } from './server'
import { UUID } from './types'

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
        .select('title,status,priority,due_date,completed_at,assignee:assigned_to(full_name),jobs(name)')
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
        .select('title,client_name,client_phone,status,source,address,updated_at,assignee:assigned_to(full_name),lead_activities(note,kind,created_at)')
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

/** The modules every current member can view. Admins (can_manage) can view everything. */
async function sharedModules(admin: Admin, chatId: string) {
  const members = await chatMembers(admin, chatId)
  if (members.length === 0) return () => false
  const rows = check(await admin.from('user_permissions').select('user_id,module,can_view,can_manage')
    .in('user_id', members.map(m => m.id))) ?? []
  const admins = new Set(rows.filter(r => r.module === 'admin' && r.can_manage).map(r => r.user_id))
  return (module: string) => members.every(m =>
    admins.has(m.id) || rows.some(r => r.user_id === m.id && r.module === module && r.can_view))
}

export async function chatToolSchemas(admin: Admin, chatId: string) {
  const everyone = await sharedModules(admin, chatId)
  return TOOLS.filter(t => t.needs.every(everyone))
    .map(({ name, description, parameters }) => ({ name, description, parameters }))
}

export async function runChatTool(admin: Admin, chatId: string, name: string, params: Params) {
  const tool = TOOLS.find(t => t.name === name)
  if (!tool) return { error: 'Unknown tool' }
  const everyone = await sharedModules(admin, chatId)
  if (!tool.needs.every(everyone)) return { error: 'Not everyone in this chat has access to that information' }
  try {
    return { data: await tool.run(admin, chatId, params) }
  } catch (err) {
    return { error: (err as Error).message }
  }
}
