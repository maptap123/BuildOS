/**
 * The BuildOS guide: what BuildOS can do, for Fixer
 * =================================================
 * One entry per feature: what it is, where it lives, and what Fixer can read or do there,
 * plus a dated "what's new" list. The deployed app serves it to Fixer through the
 * get_buildos_guide tool, so Fixer only ever sees what is actually live; navigate_to's
 * list of pages comes from here too.
 *
 * Rule: a feature isn't done until it is in this guide. guide.test.ts fails the build when
 * a page under src/app has no entry, or an entry names a page that no longer exists.
 * Words follow GLOSSARY.md.
 */

export interface GuideFeature {
  id: string
  name: string
  /** What it is, in a sentence or two. */
  what: string
  /** Pages the Office team or Crew open inside BuildOS, as URL patterns (e.g. /jobs/[id]/budget). navigate_to can send people here. */
  pages: string[]
  /** Pages BuildOS serves that are not opened from inside the app: links sent to Homeowners or subs, sign-in. navigate_to never offers these. */
  outsidePages?: string[]
  /** What Fixer can read or do here, naming its tools. Say plainly when it has none. */
  fixer: string
  /** Seed entry from #22; #23 writes the full entry. Remove when enriched. */
  seed?: true
}

export interface GuideNews {
  /** YYYY-MM-DD, newest first. */
  date: string
  text: string
}

export interface BuildosGuide {
  features: GuideFeature[]
  whatsNew: GuideNews[]
}

export const BUILDOS_GUIDE: BuildosGuide = {
  features: [
    {
      id: 'jobs', seed: true,
      name: 'Jobs',
      what: 'Every Job (signed work) with its status, Client, address and team. Deleted Jobs go to the trash and can be restored.',
      pages: ['/jobs', '/jobs/[id]', '/jobs/[id]/edit', '/jobs/trash'],
      outsidePages: ['/'], // the home address just opens Jobs
      fixer: 'Read Jobs (list_jobs, get_job), change a Job\'s status (update_job_status), search across Jobs (search_across_jobs).',
    },
    {
      id: 'leads', seed: true,
      name: 'Leads',
      what: 'Prospective work before it is signed, with its timeline, emails and Estimates. Only Leads viewers and admins see it.',
      pages: ['/leads', '/leads/[id]'],
      fixer: 'No Lead tools yet. Fixer can open the page.',
    },
    {
      id: 'estimates', seed: true,
      name: 'Estimates',
      what: 'The priced line items for a Job or Lead, grouped by Phase, built in the Estimate Builder.',
      pages: ['/jobs/[id]/estimates', '/leads/[id]/estimate'],
      fixer: 'Find past Estimates to price from (find_comparable_estimates, find_line_pricing) and add lines (add_estimate_lines).',
    },
    {
      id: 'proposals', seed: true,
      name: 'Proposals and Contracts',
      what: 'A Proposal is an Estimate shown to the Client; the Homeowner signs the Contract online.',
      pages: ['/leads/[id]/proposals/[estimateId]/print'],
      outsidePages: ['/proposals/[token]'],
      fixer: 'No Proposal or Contract tools yet.',
    },
    {
      id: 'customer-page', seed: true,
      name: 'Customer Page',
      what: 'The one private link a Homeowner keeps for their project. No login; it shows only what the office has shown.',
      pages: [],
      outsidePages: ['/c/[token]'],
      fixer: 'No Customer Page tools yet.',
    },
    {
      id: 'budget', seed: true,
      name: 'Budget and profitability',
      what: 'A Job\'s Budget lines against actual costs from QuickBooks, and its profit.',
      pages: ['/jobs/[id]/budget', '/jobs/[id]/profitability'],
      fixer: 'Read the Budget and actual costs (list_budget, get_budget_summary, list_actuals).',
    },
    {
      id: 'change-orders', seed: true,
      name: 'Change Orders',
      what: 'Changes to a signed Job\'s price or scope. The Homeowner signs them online.',
      pages: ['/jobs/[id]/change-orders/[coId]/print'],
      outsidePages: ['/co/[token]'],
      fixer: 'List and create Change Orders (list_change_orders, create_change_order).',
    },
    {
      id: 'selections', seed: true,
      name: 'Selections',
      what: 'Allowance items the Client picks (fixtures, finishes); going over an allowance makes a draft Change Order.',
      pages: ['/jobs/[id]/selections', '/jobs/[id]/selections/print'],
      outsidePages: ['/selections/[token]'],
      fixer: 'No Selections tools yet.',
    },
    {
      id: 'schedule', seed: true,
      name: 'Schedule',
      what: 'Schedule Items across all Jobs or one Job. Subs confirm their dates from a texted link.',
      pages: ['/schedule', '/jobs/[id]/schedule'],
      outsidePages: ['/appt/[token]'],
      fixer: 'Read and change Schedule Items (list_schedule, update_schedule_item) and handle sub confirmations (list_schedule_invites, respond_to_schedule_invite, log_schedule_invite_message, flag_schedule_invite).',
    },
    {
      id: 'tasks', seed: true,
      name: 'Tasks',
      what: 'To-dos across all Jobs or for one Job.',
      pages: ['/tasks', '/jobs/[id]/tasks'],
      fixer: 'List, create and update Tasks (list_tasks, create_task, update_task).',
    },
    {
      id: 'daily-logs', seed: true,
      name: 'Daily Logs',
      what: 'What happened on site each day, with photos, across all Jobs or for one Job.',
      pages: ['/logs', '/jobs/[id]/logs'],
      fixer: 'Read and write Daily Logs (list_daily_logs, create_daily_log).',
    },
    {
      id: 'documents', seed: true,
      name: 'Documents',
      what: 'Files stored on Jobs, all together or for one Job.',
      pages: ['/documents', '/jobs/[id]/documents'],
      fixer: 'No Document tools yet.',
    },
    {
      id: 'finance', seed: true,
      name: 'Finance',
      what: 'Contract, budget and actuals across every Job.',
      pages: ['/finance'],
      fixer: 'Per-Job money through the Budget tools (get_budget_summary, list_actuals).',
    },
    {
      id: 'quickbooks-approvals', seed: true,
      name: 'QuickBooks approvals',
      what: 'Changes Fixer proposes to QuickBooks wait here until an approver says yes. QuickBooks is the source of truth.',
      pages: ['/quickbooks-approvals'],
      fixer: 'Propose a QuickBooks change and check on requests (propose_quickbooks_change, list_quickbooks_change_requests). Fixer never writes to QuickBooks directly.',
    },
    {
      id: 'owners', seed: true,
      name: 'Owners View',
      what: 'Margin and billing across Jobs, for the owners only.',
      pages: ['/owners', '/owners/[jobId]'],
      fixer: 'No Owners View tools yet.',
    },
    {
      id: 'time-clock', seed: true,
      name: 'Time Clock and payroll',
      what: 'Crew clock in and out; the office reviews Shifts and prepares payroll.',
      pages: ['/time-clock', '/time-clock/shifts', '/time-clock/shifts/payroll'],
      fixer: 'No Time Clock tools yet.',
    },
    {
      id: 'team-chat', seed: true,
      name: 'Team Chat',
      what: 'Chats between the team, by Job or topic.',
      pages: ['/chat/[[...id]]'],
      fixer: 'Read and post in team chats (list_team_chats, read_team_chat, post_team_chat).',
    },
    {
      id: 'meetings', seed: true,
      name: 'Meetings',
      what: 'Record or upload a Meeting; BuildOS makes a Transcript and Fixer turns it into to-dos, answers and schedule cards. Under More.',
      pages: ['/meetings', '/meetings/[id]'],
      fixer: 'No Meeting tools yet. Fixer can open the page.',
    },
    {
      id: 'templates', seed: true,
      name: 'Templates',
      what: 'Reusable Job, Lead activity and document templates.',
      pages: ['/templates', '/templates/[kind]/[id]'],
      fixer: 'No Template tools yet.',
    },
    {
      id: 'vendors', seed: true,
      name: 'Vendors',
      what: 'Subcontractors and Suppliers.',
      pages: ['/vendors'],
      fixer: 'No Vendor tools yet.',
    },
    {
      id: 'contacts', seed: true,
      name: 'Contacts',
      what: 'People BuildOS knows: Clients and others.',
      pages: ['/contacts'],
      fixer: 'No Contact tools yet.',
    },
    {
      id: 'more', seed: true,
      name: 'More (phone menu)',
      what: 'The phone menu for everything not on the bottom tabs.',
      pages: ['/more'],
      fixer: 'Nothing to do here; open the page itself instead.',
    },
    {
      id: 'admin', seed: true,
      name: 'Admin',
      what: 'Users, invites and permissions. Admins only.',
      pages: ['/admin'],
      fixer: 'No Admin tools.',
    },
    {
      id: 'sign-in', seed: true,
      name: 'Sign-in',
      what: 'Logging in and accepting an invite.',
      pages: [],
      outsidePages: ['/login', '/welcome', '/auth/confirm'],
      fixer: 'None.',
    },
  ],
  whatsNew: [
    { date: '2026-12-10', text: 'Fixer can read this guide of what BuildOS can do (get_buildos_guide), and can open Meetings, Chat, Templates, Owners, Vendors and every other page.' },
    { date: '2026-12-09', text: 'Meetings: record or upload a Meeting under More.' },
    { date: '2026-12-07', text: 'Customer Page and online Contracts: the Homeowner signs on their link.' },
  ],
}

/** Every page pattern the guide covers, inside the app or outside it. */
export function guidedPages(guide: BuildosGuide = BUILDOS_GUIDE): string[] {
  return guide.features.flatMap(f => [...f.pages, ...(f.outsidePages ?? [])])
}

/**
 * The in-app pages navigate_to may send someone to, written the way Fixer fills them in:
 * /jobs/[id]/budget becomes /jobs/{id}/budget, and an optional catch-all (/chat/[[...id]])
 * becomes both /chat and /chat/{id}.
 */
export function navigableRoutes(guide: BuildosGuide = BUILDOS_GUIDE): string[] {
  const routes = guide.features.flatMap(f => f.pages).flatMap(page => {
    const optional = page.match(/^(.*)\/\[\[\.\.\.(\w+)\]\]$/)
    return optional ? [optional[1], `${optional[1]}/[${optional[2]}]`] : [page]
  })
  return [...new Set(routes.map(r => r.replace(/\[(\w+)\]/g, '{$1}')))]
}
