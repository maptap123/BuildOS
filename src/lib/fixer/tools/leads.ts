/**
 * Leads, Customer Pages, Proposals and Contracts: read only
 * =========================================================
 * Everything sold before it is a Job. All of it is office-only: the leads permission
 * (crew never have it). Nothing here changes a record; the Customer Page is read as the
 * office panel shows it and is never created just by looking. Changes to it are in ./customerPage.
 */
import { loadCustomerPage, officeState, type CustomerPageRow } from '@/lib/customerPages/server'
import { fail, notFoundError, ok, permError, type Admin, type FixerTool } from './types'

const LEAD_STATUSES = ['new', 'contacted', 'proposal', 'won', 'lost']

/** Contract columns safe to hand Fixer: never the drawn signatures or the frozen wording. */
const CONTRACT_COLUMNS = 'id, lead_id, job_id, estimate_id, status, contract_amount, payments, owner_names, site_address, site_city_line, jdc_signer_name, signed_at, emailed_at, email_error, created_at, updated_at'

/** The Lead a lead_id/job_id pair points at: a Job's Customer Page and Contracts live on its Lead. */
async function leadFor(db: Admin, params: Record<string, unknown>): Promise<string | null> {
  if (params.lead_id) return String(params.lead_id)
  if (!params.job_id) return null
  const { data: job, error: jobError } = await db.from('jobs').select('lead_id').eq('id', String(params.job_id)).maybeSingle()
  if (jobError) throw jobError
  if (job?.lead_id) return job.lead_id
  const { data: lead, error: leadError } = await db.from('leads').select('id').eq('converted_job_id', String(params.job_id)).limit(1).maybeSingle()
  if (leadError) throw leadError
  return lead?.id ?? null
}

export const LEAD_TOOLS: FixerTool[] = [
  {
    name: 'list_leads',
    description: 'List Leads (prospective work before it is a Job), newest first. Filter by status or search by title, Client name, email, phone or address. Office team only.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: LEAD_STATUSES },
        search: { type: 'string', description: 'Words in the title, Client name, email, phone or address' },
        limit:  { type: 'number', description: 'Default 50, max 200' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('leads', 'view')) return permError()
      const limit = Math.min(Math.max(Math.trunc(Number(params.limit) || 50), 1), 200)
      let query = db.from('leads')
        .select('id, title, status, client_name, client_email, client_phone, address, source, estimated_value, assigned_to, converted_job_id, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(limit)
      if (params.status) query = query.eq('status', String(params.status))
      const q = String(params.search ?? '').replace(/[,()]/g, ' ').trim()
      if (q) query = query.or(['title', 'client_name', 'client_email', 'client_phone', 'address'].map(c => `${c}.ilike.%${q}%`).join(','))
      const { data, error } = await query
      if (error) throw error
      return ok({ leads: data ?? [], count: data?.length ?? 0 })
    },
  },
  {
    name: 'get_lead',
    description: 'One Lead in full: details, notes, its timeline (notes, calls, texts, emails, status changes) and its Estimates. converted_job_id is the Job it became, if any. Office team only.',
    input_schema: {
      type: 'object',
      properties: { lead_id: { type: 'string' } },
      required: ['lead_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('leads', 'view')) return permError()
      const id = String(params.lead_id ?? '')
      if (!id) return fail('lead_id required', 400)
      const [{ data: lead }, { data: activities }, { data: estimates }] = await Promise.all([
        db.from('leads').select('*').eq('id', id).maybeSingle(),
        db.from('lead_activities').select('id, kind, note, email_subject, email_from, email_to, email_direction, created_at')
          .eq('lead_id', id).order('created_at', { ascending: false }).limit(100),
        db.from('estimates').select('id, title, status, version, job_id, updated_at').eq('lead_id', id).order('updated_at', { ascending: false }),
      ])
      if (!lead) return notFoundError('Lead')
      return ok({ lead, timeline: activities ?? [], estimates: estimates ?? [] })
    },
  },
  {
    name: 'get_customer_page',
    description: 'A Client\'s Customer Page as the office sees it: its private link, whether the link is on, how often the Client opened it, and when they last opened it (last_viewed_at), and every item on it (Proposals, Contract, Change Orders, Estimates, Updates) with shown/hidden, which Proposal they chose, and where each stands (for example "Waiting for the customer to sign" or "Signed 12/8/2026"). addable lists what can still be put on it. Give lead_id or job_id. To change the page when an Office-team member asks, use change_customer_page or draft_customer_page_update. Office team only.',
    input_schema: {
      type: 'object',
      properties: {
        lead_id: { type: 'string' },
        job_id:  { type: 'string' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('leads', 'view')) return permError()
      if (!params.lead_id && !params.job_id) return fail('lead_id or job_id required', 400)
      const leadId = await leadFor(db, params)
      const { data: page, error } = leadId
        ? await db.from('customer_pages').select('*').eq('lead_id', leadId).maybeSingle()
        : await db.from('customer_pages').select('*').eq('job_id', String(params.job_id)).limit(1).maybeSingle()
      if (error) throw error
      if (!page) return ok({ customer_page: null, note: 'No Customer Page yet. One is made the first time the office opens the Lead or Job in BuildOS.' })
      return ok({ customer_page: await officeState(db, await loadCustomerPage(db, page as CustomerPageRow)) })
    },
  },
  {
    name: 'list_proposals',
    description: 'The Proposals (Client packages: renders, photos, the Estimate) for a Lead, each with its name, status, the Estimate it shows and how often the Client viewed it. A Proposal built in the Customer Page builder has its pieces in order (intro, gallery, video, floor_plans, estimate, included, notes); one with pieces null is an older page written by hand. Office team only.',
    input_schema: {
      type: 'object',
      properties: { lead_id: { type: 'string' } },
      required: ['lead_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('leads', 'view')) return permError()
      const { data, error } = await db.from('proposal_pages')
        .select('id, name, status, brief, estimate_id, pieces, price_mode, price_note, view_count, last_viewed_at, created_at, updated_at')
        .eq('lead_id', String(params.lead_id ?? '')).order('sort_order').order('created_at')
      if (error) throw error
      return ok({ proposals: data ?? [], count: data?.length ?? 0 })
    },
  },
  {
    name: 'list_contracts',
    description: 'The Contracts for a Lead or Job: draft or signed, the price, the Payment Schedule, who it is for, and when it was signed. Give lead_id or job_id. Office team only.',
    input_schema: {
      type: 'object',
      properties: {
        lead_id: { type: 'string' },
        job_id:  { type: 'string' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('leads', 'view')) return permError()
      if (!params.lead_id && !params.job_id) return fail('lead_id or job_id required', 400)
      const leadId = await leadFor(db, params)
      const { data, error } = await db.from('contracts').select(CONTRACT_COLUMNS)
        .eq(leadId ? 'lead_id' : 'job_id', leadId ?? String(params.job_id)).order('created_at')
      if (error) throw error
      const contracts = (data ?? []).map(c => access.seesMoney ? c : { ...c, contract_amount: null, payments: null })
      return ok({ contracts, count: contracts.length })
    },
  },
]
