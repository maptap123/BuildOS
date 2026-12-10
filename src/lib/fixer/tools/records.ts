/**
 * Selections, Templates, Vendors, Contacts, Documents and Shifts: read only
 * ========================================================================
 * Each tool asks the same permission its page does. Money stays hidden from anyone who
 * doesn't see money (JDC's cost on a Selection choice, pay on a Shift).
 */
import { hideMoney } from '@/lib/access/access'
import { tzDayStart, addDays } from '@/lib/payroll'
import { loadSelectionsBoard } from '@/lib/selections/board'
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
    async run({ db, user, access }, params) {
      if (!access.can('selections', 'view')) return permError()
      const jobId = String(params.job_id ?? '')
      if (!jobId) return fail('job_id required', 400)
      // The same loader the Selections page uses: it first brings allowances in line with
      // the Estimate, so Fixer never reports an allowance the page has already updated.
      const board = await loadSelectionsBoard(db, jobId, user.id, { includeCost: access.seesMoney })
      return ok({
        allowances: board.allowances,
        selections: board.selections,
        overage_change_orders: board.changeOrders,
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
      for (const r of [jobs, activity, docs]) if (r?.error) throw r.error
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
        const results = await Promise.all([
          db.from('job_templates').select('*').eq('id', id).maybeSingle(),
          db.from('job_template_schedule_items').select('*').eq('template_id', id).order('sort_order'),
          db.from('job_template_tasks').select('*').eq('template_id', id).order('sort_order'),
          db.from('job_template_selections').select('*').eq('template_id', id).order('sort_order'),
        ])
        for (const r of results) if (r.error) throw r.error
        const [{ data: t }, { data: schedule }, { data: tasks }, { data: selections }] = results
        if (!t) return notFoundError('Template')
        return ok({ template: t, schedule_items: schedule ?? [], tasks: tasks ?? [], selections: selections ?? [] })
      }
      if (params.kind === 'activity' || params.kind === 'document') {
        const table = params.kind === 'activity' ? 'activity_templates' : 'document_templates'
        const { data, error } = await db.from(table).select('*').eq('id', id).maybeSingle()
        if (error) throw error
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
      // The same people the Vendors page lets in: it is also where Job builders pick subs.
      if (!access.can('vendors', 'view') && !access.can('jobs', 'create') && !access.can('jobs', 'edit')) return permError()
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
      // The same people the Contacts page lets in.
      if (!access.can('contacts', 'view') && !access.can('jobs', 'create') && !access.can('jobs', 'edit')) return permError()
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
        .select('id, file_name, folder, file_type, file_size, module, job_id, job:jobs(name, deleted_at), created_at')
        .order('created_at', { ascending: false })
        .limit(clampLimit(params.limit, 100, 500))
      if (params.job_id) query = query.eq('job_id', String(params.job_id))
      const q = String(params.search ?? '').trim()
      if (q) query = query.ilike('file_name', `%${q}%`)
      const { data, error } = await query
      if (error) throw error
      // Like the Documents page: files on a Job in the trash stay out of sight.
      const documents = ((data ?? []) as { job: { deleted_at: string | null } | null }[]).filter(d => !d.job?.deleted_at)
      return ok({ documents, count: documents.length })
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
      // Dates are New York days: from the start of date_from to the start of the day after date_to.
      const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null)
      const from = day(params.date_from)
      const to = day(params.date_to)
      if (params.date_from && !from) return fail('date_from must be YYYY-MM-DD', 400)
      if (params.date_to && !to) return fail('date_to must be YYYY-MM-DD', 400)
      if (from) query = query.gte('clock_in', tzDayStart(from).toISOString())
      if (to) query = query.lt('clock_in', tzDayStart(addDays(to, 1)).toISOString())
      const { data, error } = await query
      if (error) throw error
      return ok({ shifts: hideMoney(access, 'shift', data ?? []), count: data?.length ?? 0 })
    },
  },
]
