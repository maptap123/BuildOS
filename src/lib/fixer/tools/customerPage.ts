/**
 * Customer Page: changes an Office-team member asks for
 * =====================================================
 * Fixer changes a Client's Customer Page only through applyAction, the same office action
 * the builder uses, with the same permissions: the leads edit permission (crew never have
 * it), plus estimate editing for the Contract, Change Orders and Estimates on the page.
 * Nothing happens on its own: every call carries the person's explicit request, quoted.
 * Any "Email the customer?" draft is handed back to the person, never sent.
 */
import {
  ActionError, actionNeedsContractPerm, applyAction, ensureCustomerPage, loadCustomerPage, officeState,
  type CustomerPageRow, type OfficeAction,
} from '@/lib/customerPages/server'
import { ensureJobCustomerPage } from '@/lib/customerPages/jobPage'
import { PAGE_TABS, type PageTab } from '@/lib/customerPages/view'
import { fail, notFoundError, ok, permError, type FixerTool, type ToolContext, type ToolResult } from './types'

const ASKED = {
  instruction_quote: { type: 'string', minLength: 4, description: 'The Office-team member\'s request, quoted word for word from their latest message' },
  explicit_user_request: { type: 'boolean', enum: [true], description: 'true only if the person explicitly asked for this change in their latest message' },
}
const PAGE = {
  lead_id: { type: 'string', description: 'The Lead whose Customer Page to change (or give job_id)' },
  job_id:  { type: 'string', description: 'The Job whose Customer Page to change (or give lead_id)' },
}

const ADD_KINDS = { proposal: 'add_proposal', contract: 'add_contract', change_order: 'add_change_order', estimate: 'add_estimate' } as const

function explicitlyAsked(params: Record<string, unknown>): boolean {
  return params.explicit_user_request === true
    && typeof params.instruction_quote === 'string' && params.instruction_quote.trim().length >= 4
}

/** The Lead's or Job's Customer Page, made if the office has never opened it (as the builder does). */
async function pageFor({ db, user }: ToolContext, params: Record<string, unknown>): Promise<CustomerPageRow | ToolResult> {
  if (params.lead_id) {
    const { data, error } = await db.from('leads').select('id').eq('id', String(params.lead_id)).maybeSingle()
    if (error) throw error
    if (!data) return notFoundError('Lead')
    return ensureCustomerPage(db, String(params.lead_id), user.id)
  }
  if (params.job_id) {
    const { data, error } = await db.from('jobs').select('id').eq('id', String(params.job_id)).maybeSingle()
    if (error) throw error
    if (!data) return notFoundError('Job')
    return ensureJobCustomerPage(db, String(params.job_id), user.id)
  }
  return fail('lead_id or job_id required', 400)
}

/** Permission, explicit request and page checks, then the shared office action. */
async function runOfficeAction(ctx: ToolContext, params: Record<string, unknown>, action: OfficeAction | ToolResult): Promise<ToolResult> {
  if (!ctx.access.can('leads', 'edit')) return permError()
  if (!explicitlyAsked(params)) {
    return fail('Not changed: add "explicit_user_request": true and "instruction_quote" (the person\'s request, word for word) to the params. Any Office-team member may ask, in BuildOS, by text, or in the Fixer app; only never change a page on your own.', 400)
  }
  if (!('action' in action)) return action
  const page = await pageFor(ctx, params)
  if (!('public_token' in page)) return page
  const loaded = await loadCustomerPage(ctx.db, page)
  if (actionNeedsContractPerm(loaded, action) && !ctx.access.can('budget', 'edit')) {
    return fail('Only people who can edit estimates can change the contract, change orders or estimates on the page.', 403)
  }
  try {
    const email = await applyAction(ctx.db, loaded, ctx.user.id, action)
    const state = await officeState(ctx.db, await loadCustomerPage(ctx.db, page))
    return ok({ done: action.action, customer_page: state, email_draft: email, email_sent: false })
  } catch (e) {
    if (e instanceof ActionError) return fail(e.message, e.status)
    throw e
  }
}

function changeAction(params: Record<string, unknown>): OfficeAction | ToolResult {
  const a = params.action
  if (a === 'show' || a === 'hide' || a === 'remove') {
    return typeof params.item_id === 'string' && params.item_id ? { action: a, item_id: params.item_id } : fail('item_id required (from get_customer_page items)', 400)
  }
  if (a === 'add') {
    const ref = typeof params.ref_id === 'string' ? params.ref_id : ''
    if (!ref) return fail('ref_id required (from get_customer_page addable)', 400)
    switch (params.kind) {
      case 'proposal': return { action: ADD_KINDS.proposal, proposal_page_id: ref }
      case 'contract': return { action: ADD_KINDS.contract, contract_id: ref }
      case 'change_order': return { action: ADD_KINDS.change_order, change_order_id: ref }
      case 'estimate': return { action: ADD_KINDS.estimate, estimate_id: ref }
      default: return fail('kind must be proposal, contract, change_order or estimate', 400)
    }
  }
  if (a === 'choose_proposal') {
    return { action: 'choose', proposal_page_id: typeof params.proposal_page_id === 'string' && params.proposal_page_id ? params.proposal_page_id : null }
  }
  if (a === 'add_job_file') {
    const id = typeof params.drive_item_id === 'string' ? params.drive_item_id.trim() : ''
    if (!/^[A-Za-z0-9_\-=.$!]+$/.test(id)) return fail('drive_item_id required: a file id from list_job_folder', 400)
    const caption = typeof params.caption === 'string' && params.caption.trim() ? params.caption.trim().slice(0, 200) : null
    return { action: 'add_file', drive_item_id: id, caption, shown: false }
  }
  if (a === 'set_home_photo') {
    return typeof params.media_id === 'string' && params.media_id
      ? { action: 'set_home_photo', media_id: params.media_id }
      : fail('media_id required: the media.id of a photo item from get_customer_page', 400)
  }
  if (a === 'clear_home_photo') return { action: 'set_home_photo', media_id: null }
  if (a === 'tab_on' || a === 'tab_off') {
    return PAGE_TABS.includes(params.tab as PageTab)
      ? { action: 'set_tab', tab: params.tab as PageTab, visible: a === 'tab_on' }
      : fail('tab must be proposal, estimate, documents or updates (Home can\'t be turned off)', 400)
  }
  return fail('action must be show, hide, remove, add, add_job_file, choose_proposal, set_home_photo, clear_home_photo, tab_on or tab_off', 400)
}

export const CUSTOMER_PAGE_TOOLS: FixerTool[] = [
  {
    name: 'change_customer_page',
    description: 'Change what a Client sees on their Customer Page, ONLY when an Office-team member explicitly asks in their latest message (never on your own, never for a suggestion or a question). Same rules as the office builder. '
      + 'Call get_customer_page first for item ids and the addable list. action: show (the Client sees it; showing a Contract or Change Order offers it for signing), hide, remove (takes it off the page), '
      + 'add (kind + ref_id from addable; it is added HIDDEN, so to show it call again with show), choose_proposal (mark the Proposal the Client chose; omit proposal_page_id to clear), '
      + 'add_job_file with drive_item_id (a file id from list_job_folder for this Lead or Job) and an optional caption: copies the file onto the page HIDDEN, on the Documents tab (a JPEG/PNG/WebP/GIF goes on as a photo, anything else as a file); show it with show only if asked. '
      + 'set_home_photo with media_id (the media.id of a photo item from get_customer_page): that photo becomes the background of the Client\'s Home screen, even if the photo itself stays hidden; clear_home_photo goes back to automatic. A PDF can\'t be the Home photo. '
      + 'tab_off / tab_on with tab (turn one of the Client\'s tabs off, so they see neither it nor anything on it, or back on; Home always stays). '
      + 'The Contract, Change Orders and Estimates need someone who can edit estimates. Quote the request in instruction_quote. '
      + 'An email_draft may come back: it is NOT sent; tell the person they can email the Client from the Customer Page tab. Report only what the result says changed.',
    input_schema: {
      type: 'object',
      properties: {
        ...PAGE,
        action:  { type: 'string', enum: ['show', 'hide', 'remove', 'add', 'add_job_file', 'choose_proposal', 'set_home_photo', 'clear_home_photo', 'tab_on', 'tab_off'] },
        drive_item_id: { type: 'string', description: 'For add_job_file: the file id from list_job_folder' },
        caption: { type: 'string', description: 'For add_job_file: optional caption the Client sees' },
        media_id: { type: 'string', description: 'For set_home_photo: the media.id of a photo item from get_customer_page' },
        tab:     { type: 'string', enum: [...PAGE_TABS], description: 'For tab_on, tab_off' },
        item_id: { type: 'string', description: 'For show, hide, remove: the item id from get_customer_page' },
        kind:    { type: 'string', enum: Object.keys(ADD_KINDS), description: 'For add' },
        ref_id:  { type: 'string', description: 'For add: the id from get_customer_page addable' },
        proposal_page_id: { type: 'string', description: 'For choose_proposal' },
        ...ASKED,
      },
      required: ['action', 'instruction_quote', 'explicit_user_request'],
    },
    scopes: ['agent'],
    async run(ctx, params) {
      return runOfficeAction(ctx, params, changeAction(params))
    },
  },
  {
    name: 'draft_customer_page_update',
    description: 'Draft an Update (a short progress note) for a Client\'s Customer Page, ONLY when an Office-team member explicitly asks in their latest message. It is saved HIDDEN: the Client does not see it until someone in the office reads it and shows it on the Customer Page tab (or asks you to show it). No photos: the office adds them. Quote the request in instruction_quote, and tell the person the draft is waiting for them to show it.',
    input_schema: {
      type: 'object',
      properties: {
        ...PAGE,
        body: { type: 'string', description: 'The Update, written to the Client in plain words' },
        ...ASKED,
      },
      required: ['body', 'instruction_quote', 'explicit_user_request'],
    },
    scopes: ['agent'],
    async run(ctx, params) {
      const body = typeof params.body === 'string' ? params.body.trim().slice(0, 5000) : ''
      const action: OfficeAction | ToolResult = body
        ? { action: 'add_update', body, photos: [], hidden: true }
        : fail('body required', 400)
      return runOfficeAction(ctx, params, action)
    },
  },
]
