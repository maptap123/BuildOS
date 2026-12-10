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
import { senderNames } from './server'
import { saveProposal } from './proposals'
import { chatPermissions } from './access'
import { followUp, stopFollowing, listFollowUps, FOLLOW_UP_PARAMETERS } from './followUps'
import { leadAddresses, searchRecordEmails } from '@/lib/leads/emailSync'
import { searchQuickBooks } from '@/lib/quickbooks/lookup'
import { UUID, type ProposalAction } from './types'
import { isJobTrashed } from '@/lib/jobs/trash'
import { priceEstimate } from '@/lib/estimates/totals'
import { searchMeetings } from '@/lib/meetings/search'
import { ilikeAny } from '@/lib/supabase/search'

type Params = Record<string, unknown>

interface ChatTool {
  name: string
  description: string
  /** Permission modules every member needs `can_view` on. */
  needs: string[]
  parameters: Record<string, unknown>
  /** Reaches outside BuildOS records, so only when someone asked Fixer by name. */
  askedOnly?: boolean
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

/** Who an email search is about, taken from a record and never from free text. */
async function emailSubject(admin: Admin, p: Params) {
  if (p.lead_id) {
    const lead = check(await admin.from('leads').select('client_name,client_email').eq('id', id(p.lead_id)).single())!
    return { name: lead.client_name, addresses: leadAddresses(lead.client_email) }
  }
  if (p.job_id) {
    const jobId = id(p.job_id)
    const job = check(await admin.from('jobs').select('client_name,client_email').eq('id', jobId).single())!
    const linked = check(await admin.from('contacts').select('email').eq('job_id', jobId).limit(5)) ?? []
    const named = job.client_name
      ? check(await admin.from('contacts').select('email').ilike('full_name', term(job.client_name)).limit(5)) ?? []
      : []
    const addresses = [job.client_email, ...[...linked, ...named].map(c => c.email)].flatMap(leadAddresses)
    return { name: job.client_name, addresses: [...new Set(addresses)] }
  }
  const q = term(p.vendor)
  if (q.length < 3) throw new Error('Give a lead_id, a job_id or a vendor name')
  const vendors = check(await admin.from('vendors').select('name,contact_name,email').ilike('name', `%${q}%`).limit(3)) ?? []
  if (!vendors.length) throw new Error('No vendor by that name in BuildOS')
  return { name: vendors[0].name as string, addresses: vendors.flatMap(v => leadAddresses(v.email)) }
}

const cents = (n: number) => Math.round(n * 100) / 100

const TOOLS: ChatTool[] = [
  {
    name: 'list_follow_ups',
    description: 'Who Fixer is watching for email from for this chat, and what the team is waiting on.',
    needs: ['leads', 'jobs'],
    parameters: object({}),
    async run(admin, chatId) {
      return listFollowUps(admin, chatId)
    },
  },
  {
    name: 'follow_up_with',
    description: 'Start watching for email from a person or company, so this chat is told when they reply. Use when asked to watch, follow or let the team know.',
    needs: ['leads', 'jobs'],
    askedOnly: true,
    parameters: FOLLOW_UP_PARAMETERS,
    async run(admin, chatId, p) {
      return followUp(admin, chatId, p)
    },
  },
  {
    name: 'stop_following',
    description: 'Stop watching for email from someone, when asked to.',
    needs: ['leads', 'jobs'],
    askedOnly: true,
    parameters: object({ name: str }, ['name']),
    async run(admin, chatId, p) {
      return stopFollowing(admin, chatId, p)
    },
  },
  {
    name: 'search_email',
    description: 'Search the company Outlook mailboxes for email with a client or vendor: to or from their address, or their name in the subject. Give exactly one of lead_id (from list_leads), job_id (from list_jobs) or vendor name. Optional query: words the email must contain.',
    needs: ['leads', 'jobs', 'vendors'],
    askedOnly: true,
    parameters: object({ lead_id: uuid, job_id: uuid, vendor: str, query: str }),
    async run(admin, _chat, p) {
      const words = term(p.query).split(/\s+/).filter(Boolean)
      return searchRecordEmails(admin, await emailSubject(admin, p), words)
    },
  },
  {
    name: 'search_quickbooks',
    description: 'Look up a customer or vendor in QuickBooks, live, by part of their name (a last name works best): balances, estimates, invoices, payments received and vendor bills. Works even when there is no BuildOS job.',
    needs: ['finance', 'budget', 'jobs'],
    askedOnly: true,
    parameters: object({ name: str }, ['name']),
    async run(admin, _chat, p) {
      return searchQuickBooks(admin, p.name)
    },
  },
  {
    name: 'list_job_costs',
    description: 'Individual costs pulled from QuickBooks (who was paid, how much, when, for what), newest first, for one job, one vendor, or both.',
    needs: ['finance', 'budget', 'jobs'],
    parameters: object({ job_id: uuid, vendor: str }),
    async run(admin, _chat, p) {
      const vendor = term(p.vendor)
      if (!p.job_id && !vendor) throw new Error('Give a job_id or a vendor name')
      let query = admin.from('actuals')
        .select('incurred_date,vendor_name,amount,status,description,invoice_number,qb_item_name,jobs(name)', { count: 'exact' })
        .order('incurred_date', { ascending: false }).limit(60)
      if (p.job_id) query = query.eq('job_id', id(p.job_id))
      if (vendor) query = query.ilike('vendor_name', `%${vendor}%`)
      const { data, error, count } = await query
      const costs = check({ data, error }) ?? []
      return { matching_costs: count, shown: costs.length, shown_total: cents(costs.reduce((s, c) => s + Number(c.amount ?? 0), 0)), costs }
    },
  },
  {
    name: 'get_lead',
    description: 'Everything on one lead: details and its timeline of notes, calls, texts, meetings and logged emails. lead_id comes from list_leads.',
    needs: ['leads'],
    parameters: object({ lead_id: uuid }, ['lead_id']),
    async run(admin, _chat, p) {
      const leadId = id(p.lead_id)
      const [lead, timeline] = await Promise.all([
        admin.from('leads').select('title,client_name,client_email,client_phone,source,status,estimated_value,notes,address,created_at,updated_at,converted_job_id,assignee:assigned_to(full_name)').eq('id', leadId).single(),
        admin.from('lead_activities').select('kind,note,created_at,email_subject,email_direction').eq('lead_id', leadId).order('created_at', { ascending: false }).limit(60),
      ])
      return { lead: check(lead), timeline: (check(timeline) ?? []).map(a => ({ ...a, note: String(a.note ?? '').slice(0, 800) })) }
    },
  },
  {
    name: 'list_estimates',
    description: 'BuildOS estimates for a job or lead, or matching a name: status, scope, price from their lines, and whether the client answered.',
    needs: ['estimates', 'jobs', 'leads'],
    parameters: object({ job_id: uuid, lead_id: uuid, search: str }),
    async run(admin, _chat, p) {
      let query = admin.from('estimates')
        .select('id,title,job_name,client_name,status,version,scope_text,created_at,updated_at,client_approved_at,client_rejected_at')
        .order('updated_at', { ascending: false }).limit(8)
      const q = term(p.search)
      if (p.job_id) query = query.eq('job_id', id(p.job_id))
      else if (p.lead_id) query = query.eq('lead_id', id(p.lead_id))
      else if (q) query = query.or(ilikeAny(['title', 'job_name', 'client_name'], q) ?? 'id.is.null')
      else throw new Error('Give a job_id, lead_id or name')
      const estimates = check(await query) ?? []
      return Promise.all(estimates.map(async ({ id: estimateId, scope_text, ...estimate }) => {
        const lines = check(await admin.from('estimate_lines').select('quantity,unit_cost,markup_pct').eq('estimate_id', estimateId).limit(1000)) ?? []
        return {
          ...estimate,
          scope: String(scope_text ?? '').slice(0, 800),
          line_count: lines.length,
          price_from_lines: cents(priceEstimate(lines).price),
        }
      }))
    },
  },
  {
    name: 'list_documents',
    description: 'Names of files saved on a job or lead (you cannot open them). Optional search by file name.',
    needs: ['documents', 'jobs', 'leads'],
    parameters: object({ job_id: uuid, lead_id: uuid, search: str }),
    async run(admin, _chat, p) {
      const q = term(p.search)
      if (!p.job_id && !p.lead_id && !q) throw new Error('Give a job_id, lead_id or file name')
      let query = admin.from('documents').select('file_name,folder,module,created_at,jobs(name)')
        .order('created_at', { ascending: false }).limit(50)
      if (p.job_id) query = query.eq('job_id', id(p.job_id))
      if (p.lead_id) query = query.eq('related_record_id', id(p.lead_id))
      if (q) query = query.ilike('file_name', `%${q}%`)
      return check(await query)
    },
  },
  {
    name: 'search_meetings',
    description: 'Search the office’s recorded Meetings (what was said, not signed records) by words, or list the Meetings about a job_id or lead_id. Use when the other records don’t answer a question. Always name the meeting and its date when you use one, and prefer a signed Contract or Change Order if they disagree.',
    needs: ['meetings'],
    parameters: object({ query: str, job_id: uuid, lead_id: uuid }),
    async run(admin, _chat, p) {
      return searchMeetings(admin, p)
    },
  },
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
        .is('deleted_at', null)
        .order('created_at', { ascending: false }).limit(25)
      const q = term(p.search)
      if (q) query = query.or(ilikeAny(['name', 'client_name', 'job_number', 'site_address'], q) ?? 'id.is.null')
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
      if (q) query = query.or(ilikeAny(['title', 'client_name', 'address'], q) ?? 'id.is.null')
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

export interface ChatJobContext {
  chatId: string
  fixerJobId: string
  requestedBy: string | null
  /** Asked by name. Only then may Fixer draft changes. */
  mentioned: boolean
}

export async function chatToolSchemas(admin: Admin, chatId: string, mentioned: boolean) {
  const access = await chatPermissions(admin, chatId)
  return [
    ...TOOLS.filter(t => (mentioned || !t.askedOnly) && t.needs.every(access.everyone)),
    ...(mentioned ? PROPOSALS.filter(t => access.canDraft(t.action)) : []),
  ].map(({ name, description, parameters }) => ({ name, description, parameters }))
}

export async function runChatTool(admin: Admin, context: ChatJobContext, name: string, params: Params) {
  const lookup = TOOLS.find(t => t.name === name)
  const proposal = PROPOSALS.find(t => t.name === name)
  if (!lookup && !proposal) return { error: 'Unknown tool' }
  const access = await chatPermissions(admin, context.chatId)
  if (lookup && !lookup.needs.every(access.everyone)) return { error: 'Not everyone in this chat has access to that information' }
  if (lookup?.askedOnly && !context.mentioned) return { error: 'That lookup is only available when someone asks Fixer by name' }
  if (proposal && !context.mentioned) return { error: 'Changes can only be drafted when someone asks Fixer by name' }
  if (proposal && !access.canDraft(proposal.action)) return { error: 'That change isn’t available in this chat because of its members’ permissions' }
  // A job in the trash is off limits to every chat tool (lookups and drafts alike).
  if (typeof params.job_id === 'string' && params.job_id && await isJobTrashed(admin, params.job_id)) {
    return { error: 'That job is in the trash' }
  }
  try {
    return { data: lookup ? await lookup.run(admin, context.chatId, params) : await saveProposal(admin, context, proposal!.action, params) }
  } catch (err) {
    return { error: (err as Error).message }
  }
}

/**
 * Lookups for Fixer's background reading of a Meeting. Meetings are office-only, so these
 * run without the per-member check a chat answer needs.
 */
export function meetingLookupSchemas(names: readonly string[]) {
  return TOOLS.filter(t => names.includes(t.name)).map(({ name, description, parameters }) => ({ name, description, parameters }))
}

export async function runMeetingLookup(admin: Admin, chatId: string, name: string, params: Params) {
  const tool = TOOLS.find(t => t.name === name)
  if (!tool) return null
  if (typeof params.job_id === 'string' && params.job_id && await isJobTrashed(admin, params.job_id)) {
    return { error: 'That job is in the trash' }
  }
  try {
    return { data: await tool.run(admin, chatId, params) }
  } catch (err) {
    return { error: (err as Error).message }
  }
}
