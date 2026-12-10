/**
 * Selections, Templates, Vendors, Contacts, Documents and Shifts: read only
 * ========================================================================
 * Each tool asks the same permission its page does. Money stays hidden from anyone who
 * doesn't see money (JDC's cost on a Selection choice, pay on a Shift).
 */
import { hideMoney } from '@/lib/access/access'
import { fail, notFoundError, ok, permError, type FixerTool } from './types'

const TEMPLATE_KINDS = ['job', 'activity', 'document']
const VENDOR_TYPES = ['subcontractor', 'supplier', 'equipment', 'other']

function clampLimit(value: unknown, fallback: number, max: number) {
  return Math.min(Math.max(Math.trunc(Number(value) || fallback), 1), max)
}

export const RECORD_TOOLS: FixerTool[] = [
  {
    name: 'list_selections',
    description: 'A Job\'s Selections: each allowance (amount, spent, left) and each item the Client picks (fixtures, finishes) with its choices, which one is picked, the deadline and status, plus any Change Orders made for going over an allowance.',
    input_schema: {
      type: 'object',
      properties: { job_id: { type: 'string' } },
      required: ['job_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('selections', 'view')) return permError()
      const jobId = String(params.job_id ?? '')
      if (!jobId) return fail('job_id required', 400)
      const [{ data: allowances }, { data: selections }, { data: overageCOs }] = await Promise.all([
        db.from('allowances').select('id, title, cost_code, amount, allowance_text, needs_review').eq('job_id', jobId).order('created_at'),
        db.from('selections')
          .select('id, title, location, cost_code, status, deadline, instructions, allowance_id, choices:selection_choices(id, title, details, client_price, builder_cost, is_selected, selected_at, product_url, vendor:vendors(name))')
          .eq('job_id', jobId).order('sort_order').order('created_at'),
        db.from('change_orders').select('id, co_number, title, status, amount, allowance_id').eq('job_id', jobId).not('allowance_id', 'is', null),
      ])
      const picks = (selections ?? []) as { allowance_id: string | null; choices: { is_selected: boolean; client_price: number }[] }[]
      const summary = (allowances ?? []).map(a => {
        const spent = picks.filter(s => s.allowance_id === a.id)
          .flatMap(s => s.choices).filter(c => c.is_selected).reduce((t, c) => t + Number(c.client_price), 0)
        return { ...a, amount: Number(a.amount), spent, remaining: Number(a.amount) - spent }
      })
      return ok({
        allowances: summary,
        selections: hideMoney(access, 'selection', selections ?? []),
        overage_change_orders: overageCOs ?? [],
      })
    },
  },
  {
    name: 'list_templates',
    description: 'BuildOS templates: Job templates (a ready set of Schedule Items, Tasks and Selections to put on a new Job), Lead activity templates (follow-up steps for a Lead), and document templates (standard wording). Optionally one kind.',
    input_schema: {
      type: 'object',
      properties: { kind: { type: 'string', enum: TEMPLATE_KINDS } },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('jobs', 'view')) return permError()
      const want = (k: string) => !params.kind || params.kind === k
      const [jobs, activity, docs] = await Promise.all([
        want('job') ? db.from('job_templates').select('id, name, description, work_days, updated_at').order('name') : null,
        want('activity') ? db.from('activity_templates').select('id, name, description, updated_at').order('name') : null,
        want('document') ? db.from('document_templates').select('id, kind, name, is_default, updated_at').order('name') : null,
      ])
      return ok({
        ...(jobs ? { job: jobs.data ?? [] } : {}),
        ...(activity ? { activity: activity.data ?? [] } : {}),
        ...(docs ? { document: docs.data ?? [] } : {}),
      })
    },
  },
  {
    name: 'get_template',
    description: 'One template in full: for a Job template its Schedule Items, Tasks and Selections; for a Lead activity template its steps; for a document template its wording.',
    input_schema: {
      type: 'object',
      properties: {
        kind:        { type: 'string', enum: TEMPLATE_KINDS },
        template_id: { type: 'string' },
      },
      required: ['kind', 'template_id'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('jobs', 'view')) return permError()
      const id = String(params.template_id ?? '')
      if (params.kind === 'job') {
        const [{ data: t }, { data: schedule }, { data: tasks }, { data: selections }] = await Promise.all([
          db.from('job_templates').select('*').eq('id', id).maybeSingle(),
          db.from('job_template_schedule_items').select('*').eq('template_id', id),
          db.from('job_template_tasks').select('*').eq('template_id', id),
          db.from('job_template_selections').select('*').eq('template_id', id),
        ])
        if (!t) return notFoundError('Template')
        return ok({ template: t, schedule_items: schedule ?? [], tasks: tasks ?? [], selections: selections ?? [] })
      }
      if (params.kind === 'activity' || params.kind === 'document') {
        const table = params.kind === 'activity' ? 'activity_templates' : 'document_templates'
        const { data } = await db.from(table).select('*').eq('id', id).maybeSingle()
        return data ? ok({ template: data }) : notFoundError('Template')
      }
      return fail(`kind must be one of ${TEMPLATE_KINDS.join(', ')}`, 400)
    },
  },
  {
    name: 'list_vendors',
    description: 'Vendors: the outside companies JDC works with (Subcontractors, Suppliers, Equipment, Other), with trade, contact name, phone, email, license and insurance expiry. Filter by type or search by name or trade.',
    input_schema: {
      type: 'object',
      properties: {
        vendor_type: { type: 'string', enum: VENDOR_TYPES },
        search:      { type: 'string', description: 'Words in the name, trade or contact name' },
        include_inactive: { type: 'boolean', description: 'Also list Vendors marked inactive' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('vendors', 'view')) return permError()
      let query = db.from('vendors')
        .select('id, name, vendor_type, trade, contact_name, phone, email, address, city, state, zip, license_number, insurance_expiry, is_active, notes')
        .order('name')
      if (!params.include_inactive) query = query.eq('is_active', true)
      if (params.vendor_type) query = query.eq('vendor_type', String(params.vendor_type))
      const q = String(params.search ?? '').replace(/[,()]/g, ' ').trim()
      if (q) query = query.or(`name.ilike.%${q}%,trade.ilike.%${q}%,contact_name.ilike.%${q}%`)
      const { data, error } = await query
      if (error) throw error
      return ok({ vendors: data ?? [], count: data?.length ?? 0 })
    },
  },
  {
    name: 'list_contacts',
    description: 'Contacts: people on Jobs (Clients and others) with phone, email and address. Filter by job_id or search by name, email or phone.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string' },
        search: { type: 'string', description: 'Words in the name, email or phone' },
        limit:  { type: 'number', description: 'Default 100, max 500' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('contacts', 'view') && !access.can('jobs', 'view')) return permError()
      let query = db.from('contacts')
        .select('id, full_name, email, phone, address, city, state, postal_code, is_primary, notes, job_id, job:jobs(name)')
        .order('full_name')
        .limit(clampLimit(params.limit, 100, 500))
      if (params.job_id) query = query.eq('job_id', String(params.job_id))
      const q = String(params.search ?? '').replace(/[,()]/g, ' ').trim()
      if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`)
      const { data, error } = await query
      if (error) throw error
      return ok({ contacts: data ?? [], count: data?.length ?? 0 })
    },
  },
  {
    name: 'list_documents',
    description: 'Files stored on Jobs in BuildOS (names, folder, type, size, date), newest first. Filter by job_id or search the file name. Lists files only; it cannot open or read what is inside them.',
    input_schema: {
      type: 'object',
      properties: {
        job_id: { type: 'string' },
        search: { type: 'string', description: 'Words in the file name' },
        limit:  { type: 'number', description: 'Default 100, max 500' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('documents', 'view')) return permError()
      let query = db.from('documents')
        .select('id, file_name, folder, file_type, file_size, module, job_id, job:jobs(name), created_at')
        .order('created_at', { ascending: false })
        .limit(clampLimit(params.limit, 100, 500))
      if (params.job_id) query = query.eq('job_id', String(params.job_id))
      const q = String(params.search ?? '').trim()
      if (q) query = query.ilike('file_name', `%${q}%`)
      const { data, error } = await query
      if (error) throw error
      return ok({ documents: data ?? [], count: data?.length ?? 0 })
    },
  },
  {
    name: 'list_shifts',
    description: 'Time Clock Shifts (clock in and out, hours, overtime, approval status), newest first. The Office team sees everyone\'s and can filter by user_id; anyone else sees only their own. Pay is hidden from anyone who doesn\'t see money. Dates are YYYY-MM-DD.',
    input_schema: {
      type: 'object',
      properties: {
        job_id:          { type: 'string' },
        user_id:         { type: 'string', description: 'Office team only' },
        approval_status: { type: 'string', description: 'For example pending or approved' },
        date_from:       { type: 'string' },
        date_to:         { type: 'string' },
        limit:           { type: 'number', description: 'Default 100, max 500' },
      },
    },
    scopes: ['agent'],
    async run({ db, user, access }, params) {
      let query = db.from('time_entries')
        .select('id, user_id, job_id, clock_in, clock_out, break_minutes, regular_hours, overtime_hours, approval_status, cost_code, notes, hourly_rate, overtime_rate, labor_cost, user:users!user_id(full_name), job:jobs!job_id(name)')
        .order('clock_in', { ascending: false })
        .limit(clampLimit(params.limit, 100, 500))
      if (!access.isOffice) query = query.eq('user_id', user.id)
      else if (params.user_id) query = query.eq('user_id', String(params.user_id))
      if (params.job_id) query = query.eq('job_id', String(params.job_id))
      if (params.approval_status) query = query.eq('approval_status', String(params.approval_status))
      if (params.date_from) query = query.gte('clock_in', String(params.date_from))
      if (params.date_to) query = query.lte('clock_in', `${params.date_to}T23:59:59`)
      const { data, error } = await query
      if (error) throw error
      return ok({ shifts: hideMoney(access, 'shift', data ?? []), count: data?.length ?? 0 })
    },
  },
]
