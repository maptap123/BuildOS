/**
 * QuickBooks changes: propose only
 * ================================
 * Fixer can only PROPOSE. The change waits for an approver in qb_approvers; BuildOS sends
 * it to QuickBooks after they approve. See lib/quickbooks/changeRequests.ts. QuickBooks
 * changes are money, so both tools need finance access: never for crew.
 */
import { proposeQuickBooksChange, listQuickBooksChangeRequests } from '@/lib/quickbooks/changeRequests'
import { fail, ok, permError, type FixerTool } from './types'

export const QUICKBOOKS_TOOLS: FixerTool[] = [
  {
    name: 'propose_quickbooks_change',
    description: 'PROPOSE a change to QuickBooks: create/edit a customer or job, create/edit/delete/void/send an invoice or estimate. This does NOT change QuickBooks. It queues the change; August, Lisa, Jason or Evelyn must approve it in BuildOS first. Always look the record up (read QuickBooks) before proposing an edit, never guess IDs. entity: customer|invoice|estimate. action: create|update|delete|void|send|deactivate. Customers cannot be deleted, use deactivate. A job is a customer with Job:true and ParentRef:{value:<parent customer ID>}. entity_id is required for everything except create. data holds ONLY the fields to set (unknown fields are rejected). For invoices/estimates data needs CustomerRef:{value}, and Line:[{Description, Amount, DetailType:"SalesItemLineDetail", SalesItemLineDetail:{ItemRef:{value}, Qty, UnitPrice}}]; on update, Line replaces ALL existing lines, so send the full list. send emails the invoice/estimate (optional send_to). Tell the person it is waiting for approval; never say it was done.',
    input_schema: {
      type: 'object',
      properties: {
        entity:    { type: 'string', enum: ['customer', 'invoice', 'estimate'] },
        action:    { type: 'string', enum: ['create', 'update', 'delete', 'void', 'send', 'deactivate'] },
        entity_id: { type: 'string', description: 'QuickBooks numeric ID of the existing record (not for create)' },
        data:      { type: 'object', description: 'Fields to set, for create or update only' },
        send_to:   { type: 'string', description: 'Email address, for action send only' },
        reason:    { type: 'string', description: 'Why, in one sentence. Shown to the approver.' },
        requested_by_name: { type: 'string', description: 'Who asked for it, if known' },
        job_id:    { type: 'string', description: 'BuildOS job UUID this relates to, if any' },
      },
      required: ['entity', 'action'],
    },
    scopes: ['agent'],
    async run({ db, user, access }, params) {
      if (!access.can('finance', 'view')) return permError()
      const r = await proposeQuickBooksChange(db, user.id, params)
      return r.ok ? ok(r.data) : fail(r.error as string, 400, { problems: r.problems })
    },
  },
  {
    name: 'list_quickbooks_change_requests',
    description: 'Check the status of QuickBooks changes you proposed: pending, executed, failed, rejected or expired. Pass request_id for one, or status to filter.',
    input_schema: {
      type: 'object',
      properties: {
        request_id: { type: 'string' },
        status: { type: 'string', enum: ['pending', 'approving', 'executed', 'failed', 'rejected', 'expired'] },
        limit: { type: 'number' },
      },
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('finance', 'view')) return permError()
      const r = await listQuickBooksChangeRequests(db, params)
      return r.ok ? ok(r.data) : fail(r.error, 500)
    },
  },
]
