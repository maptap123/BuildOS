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
import { appUrl } from '@/lib/appUrl'

export interface GuideFeature {
  id: string
  name: string
  /** What it is, in a sentence or two. */
  what: string
  /** Pages the Office team or Crew open inside BuildOS, as URL patterns (e.g. /jobs/[id]/budget). navigate_to can send people here. */
  pages: string[]
  /** Pages BuildOS serves that are not opened from inside the app: links sent to Clients or subs, sign-in. navigate_to never offers these. */
  outsidePages?: string[]
  /** What Fixer can read or do here, naming its tools. Say plainly when it has none. */
  fixer: string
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
      id: 'jobs',
      name: 'Jobs',
      what: 'Every Job (work JDC is performing, usually created from a Lead) with its status, Client, address, project manager and superintendent. The Job page is the hub that links to its Budget, Schedule, Tasks, Daily Logs, Selections, Estimates, Documents and Customer Page. Deleted Jobs go to the trash and can be restored by someone allowed to delete Jobs.',
      pages: ['/jobs', '/jobs/[id]', '/jobs/[id]/edit', '/jobs/trash'],
      outsidePages: ['/'], // the home address just opens Jobs
      fixer: 'Read Jobs (list_jobs, get_job) and search Jobs, Tasks and Schedule Items together (search_across_jobs). Can change a Job\'s status (update_job_status). Cannot create, edit details of, delete or restore a Job. Contract amounts are hidden from anyone who does not see money.',
    },
    {
      id: 'leads',
      name: 'Leads',
      what: 'A Lead is prospective work and the permanent sales record: Client contact details, status (new, contacted, proposal, won, lost), notes, and a timeline of calls, texts, notes, status changes and Outlook emails that log themselves. Website quote requests arrive as new Leads. When a Lead is won it becomes a Job and the two stay linked. Office team only.',
      pages: ['/leads', '/leads/[id]'],
      fixer: 'Read Leads (list_leads, get_lead: details, timeline and its Estimates). Cannot create or edit a Lead, change its status, log an activity or turn it into a Job yet; the office does that on the Lead page.',
    },
    {
      id: 'estimates',
      name: 'Estimates',
      what: 'The numbers for a Lead or Job: Lines with cost (labor, material and sub), markup and price, grouped into Phases named after cost code divisions, built in the Estimate Builder. The Client sees each line under its Phase with no line prices, only the one total. The printout (Client version or internal worksheet) is still the Estimate.',
      pages: ['/jobs/[id]/estimates', '/leads/[id]/estimate', '/leads/[id]/proposals/[estimateId]/print'],
      fixer: 'Price from JDC\'s past Estimates (find_comparable_estimates, find_line_pricing) and propose new lines on an Estimate (add_estimate_lines); proposed lines wait in the Estimate Builder for staff to approve. Line names always come from a past Estimate or the cost book. See which Estimates a Lead has with get_lead. Inside the Estimate Builder\'s Fixer panel, Fixer can also read and change existing lines when told to.',
    },
    {
      id: 'proposals',
      name: 'Proposals',
      what: 'The Client-facing package for deciding whether to go ahead: renders and photos, with the Estimate attached. A Lead can have several (Option 1, Option 2). A Proposal has no page of its own in BuildOS: it is built in the Customer Page builder on the Lead (and its Job) and shown to the Client on their Customer Page. The office builds it from pieces in any order: title and intro, photos and renders (a gallery), a video, floor plans (images or PDFs), the Estimate (shown the Client way: each line\'s cost code, description, quantity and unit, and one total, never line prices), an "included / not included" list, and notes. In the builder: "Build a Proposal" (in the rail or on the Proposal tab) makes a new one, hidden, named Option 1, Option 2 and so on; open it to rename it, add pieces, upload photos, videos or plans to it, pick its Estimate, drag pieces into order or move them up and down, remove pieces, then Save. A Proposal has at most one Estimate: when the office marks a Proposal "Chosen", that Estimate is the one the Contract comes from. Rosie Swanson-Hall\'s two older Proposals were written by hand as their own pages; they still work as they are, and no new ones are made that way. Proposals belong to a Lead, so a Job made without a Lead has none.',
      pages: [],
      fixer: 'See a Lead\'s Proposals, their status, their pieces in order and how often the Client viewed them (list_proposals), and which are shown on the Customer Page (get_customer_page). When an Office-team member asks, can show, hide, add or remove a Proposal on the Customer Page and mark the one the Client chose (change_customer_page). Drafts a Proposal when the office uses Draft with Fixer in the Customer Page builder. That request comes to the full Fixer as a chat turn carrying a pass for that one draft; with it Fixer can open the Lead\'s or Job\'s job folder (list_job_folder), copy plans, renders or photos from it into the draft (add_job_file_to_draft), read anything else in BuildOS, and save the draft (draft_proposal): it writes the words and arranges the pieces from the files the office dropped in, the job-folder files it picked and the Estimate the office picked, saved hidden for the office to edit and show. It never changes the Estimate or adds, edits or removes Estimate lines, and cannot draft a Proposal without that request or edit one the Client can already see. list_job_folder also works from chat for any Lead or Job (read-only).',
    },
    {
      id: 'contracts',
      name: 'Contracts',
      what: 'The signed agreement: JDC\'s standard wording plus the accepted Estimate, price and Payment Schedule. Set up in the Estimate Builder\'s Contract panel, already signed for JDC by Lisa Cox; the Client signs online on their Customer Page (or the Estimate\'s shared link) and the price locks. A signed Contract cannot be edited; changes go through Change Orders.',
      pages: [],
      outsidePages: ['/proposals/[token]'],
      fixer: 'Read a Lead\'s or Job\'s Contracts: draft or signed, price, Payment Schedule and when it was signed (list_contracts). Cannot set up, change or send a Contract.',
    },
    {
      id: 'customer-page',
      name: 'Customer Page',
      what: 'The single private link a Client keeps for one Lead and the Job it becomes: Proposal options, the Contract to sign, Change Orders to sign, an "action needed" notice, and Updates (weekly posts with photos the office picks). A Job created without a Lead gets its own Customer Page. An Estimate can be shown on it by itself, not only inside a Proposal, and the Client always sees it with no line prices, only the one total. The Client sees it like an app in JDC\'s colors: a Home screen with a photo, a "Needs you" card for anything to sign, and tabs (along the bottom on a phone, across the top on a computer, where the page uses the full width): Home, Proposal (the Proposals), Estimate (the Estimates the office shows plus the Contract\'s Estimate once the Contract is shown, always without line prices; the tab only appears when there is one), Documents (the Contract and Change Orders, signed there, plus photos and files the office picked: the Client can open or download them) and Updates. A link can open a tab directly, e.g. /c/<token>?tab=estimate. The Home screen\'s photo is the one the office picked from the page\'s photos (in the builder: open a photo, Use as Home photo; it shows on Home even if the photo itself stays hidden), else the first picture in the first shown Proposal, else plain navy. A picture added from the job folder goes on as a photo. The office can turn any tab but Home off by hand (a switch on each tab in the builder; the rail marks it Off): the Client then sees neither the tab nor anything on it, and turning it back on brings everything back as it was. The office builds it on the Customer Page tab: on a Lead it is the tab at /leads/[id]?tab=customer-page, on a Job its own page /jobs/[id]/customer-page. On a computer the tab is the builder: a navy rail lists the Client\'s tabs (Home, Proposal, Estimate, Documents, Updates) with what is on each, a Hidden list, and everything in the Lead or Job not on the page yet; the middle edits the selected item (show or hide, mark a Proposal chosen, show the Contract or a Change Order for signing, write or edit an Update, build a Proposal from pieces (see Proposals), take it off the page); the right side is Draft with Fixer: drop in photos, renders or plans, pick an Estimate and write a few sentences, and Fixer lays out a draft Proposal (hidden) to open and edit; the rail also has Add photos (pick from the Job\'s Daily Logs or upload) and Add files from the job folder (floor plans, PDFs, spec sheets from the Job\'s SharePoint folder, or the Lead\'s before there is a Job; the file is copied onto the page when picked). Daily Log photos and job-folder files never reach the Client unless someone picks them, and they start hidden unless the office ticks Show now. A live phone-sized preview shows exactly what the Client sees. The office drags items into the order the Client sees them in (Updates always show newest first). Nothing shows by itself: anything added starts hidden. The Home tab has the link (turn off, turn on, make a new one) and when the Client last opened it, and after a change BuildOS offers to email the Client. On a phone the tab only shows a preview of what the Client sees. On a computer the tab is the full builder (show, hide, remove, add, post Updates, email the Client the link, turn the link off); on a phone it only shows a preview of what the Client sees. The Estimate Builder also has an "Add to Customer Page" button: it adds that Estimate to the Lead\'s Customer Page hidden or shown (the office picks; never automatic), and once it is there shows whether the Client sees it and lets the office show or hide it. Needs permission to edit estimates. Clients never log in.',
      pages: ['/jobs/[id]/customer-page'],
      outsidePages: ['/c/[token]'],
      fixer: 'Read a Customer Page as the office sees it: its link, whether it is on, how often the Client opened it, and every item with whether it is shown and where it stands (get_customer_page). When an Office-team member asks, show, hide, add or remove an item, copy a job-folder file onto the page (hidden; pictures go on as photos), pick the Home photo, mark the Proposal the Client chose, and turn a tab off or back on (change_customer_page), and draft an Update, saved hidden until someone in the office shows it (draft_customer_page_update). Same permissions as the builder: the Contract, Change Orders and Estimates need someone who can edit estimates; crew can never change it. Can show, hide or remove a photo or file already on the page (by its item id). Never acts on its own, and cannot upload photos or add Daily Log photos, email the Client or turn the link off.',
    },
    {
      id: 'budget',
      name: 'Budget and profitability',
      what: 'A Job\'s Budget (its internal spend plan, by cost code and Phase) against actual costs pulled from QuickBooks, and the Job\'s profit. People who do not see money cannot open these pages.',
      pages: ['/jobs/[id]/budget', '/jobs/[id]/profitability'],
      fixer: 'Read the Budget lines (list_budget), the money summary with approved Change Orders (get_budget_summary) and actual costs (list_actuals). Cannot change the Budget. Only for people who see money.',
    },
    {
      id: 'change-orders',
      name: 'Change Orders',
      what: 'Added or changed work after the Contract, numbered CO-001, CO-002 on the Job. The Client signs them online the same way as the Contract, on their Customer Page (older ones by their own link). Going over a Selections allowance makes a draft Change Order.',
      pages: ['/jobs/[id]/change-orders/[coId]/print'],
      outsidePages: ['/co/[token]'],
      fixer: 'List a Job\'s Change Orders with status and whether the Client signed or declined (list_change_orders), see which are on the Customer Page (get_customer_page), and create a draft Change Order (create_change_order). When an Office-team member who can edit estimates asks, can show one on the Customer Page, which offers it to the Client for signing (change_customer_page). Cannot approve one. Only for people who see money.',
    },
    {
      id: 'selections',
      name: 'Selections',
      what: 'The allowances pulled from a Job\'s Estimate and the items the Client picks against them (fixtures, finishes), each with choices, a deadline and a status. Going over an allowance makes a draft Change Order. The Client picks from a shared link; Crew can check Selections.',
      pages: ['/jobs/[id]/selections', '/jobs/[id]/selections/print'],
      outsidePages: ['/selections/[token]'],
      fixer: 'Read a Job\'s allowances (amount, spent, left), Selections with their choices and which is picked, and overage Change Orders (list_selections). JDC\'s cost on a choice is hidden from anyone who does not see money. Cannot add or change Selections yet.',
    },
    {
      id: 'schedule',
      name: 'Schedule',
      what: 'Schedule Items (blocks of work with dates and assignees) across all Jobs or for one Job. Subs are texted a link to confirm their dates.',
      pages: ['/schedule', '/jobs/[id]/schedule'],
      outsidePages: ['/appt/[token]'],
      fixer: 'Read and change Schedule Items (list_schedule, update_schedule_item). Over text, handles subs confirming their dates (list_schedule_invites, respond_to_schedule_invite, log_schedule_invite_message, flag_schedule_invite).',
    },
    {
      id: 'tasks',
      name: 'Tasks',
      what: 'To-dos with a status, priority, due date and assignee, across all Jobs or for one Job.',
      pages: ['/tasks', '/jobs/[id]/tasks'],
      fixer: 'List, create and update Tasks on a Job (list_tasks, create_task, update_task).',
    },
    {
      id: 'daily-logs',
      name: 'Daily Logs',
      what: 'The daily field update for a Job, usually with photos, across all Jobs or for one Job. Daily Log photos never reach the Client unless the office picks them for a Customer Page Update.',
      pages: ['/logs', '/jobs/[id]/logs'],
      fixer: 'Read and write Daily Logs (list_daily_logs, create_daily_log). Cannot add photos.',
    },
    {
      id: 'documents',
      name: 'Documents',
      what: 'Files stored on Jobs in BuildOS, all together or for one Job. The Job page also shows its OneDrive folder files.',
      pages: ['/documents', '/jobs/[id]/documents'],
      fixer: 'List files by Job or name (list_documents). Cannot open what is inside a file, upload or delete one.',
    },
    {
      id: 'finance',
      name: 'Finance',
      what: 'Contract, Budget and actual costs across every Job on one page. For people who see money.',
      pages: ['/finance'],
      fixer: 'No company-wide money tool: read one Job at a time (get_budget_summary, list_actuals).',
    },
    {
      id: 'quickbooks-approvals',
      name: 'QuickBooks approvals',
      what: 'QuickBooks is the source of truth for money; BuildOS only reads it, except for changes Fixer proposes. Each proposed change (customer, invoice, estimate) waits here until August, Lisa, Jason or Evelyn approves it, and only then is it sent to QuickBooks.',
      pages: ['/quickbooks-approvals'],
      fixer: 'Propose a QuickBooks change and check where requests stand (propose_quickbooks_change, list_quickbooks_change_requests). Never changes QuickBooks directly and cannot approve its own requests.',
    },
    {
      id: 'owners',
      name: 'Owners View',
      what: 'The owners\' overview across Jobs: costs (QuickBooks plus Time Clock labor), billings, margin on billings and progress, with who is clocked in right now, and a page per Job. Only people given the owners permission see it, not the whole office.',
      pages: ['/owners', '/owners/[jobId]'],
      fixer: 'No Owners View tool. For one Job\'s money use get_budget_summary and list_actuals; for who is on the clock use list_shifts.',
    },
    {
      id: 'time-clock',
      name: 'Time Clock and payroll',
      what: 'Crew clock in and out on a Job from their phone. The Office team reviews and approves Shifts, and prepares payroll: the weekly payroll report and a draft Outlook email to the payroll company (a draft only, never sent).',
      pages: ['/time-clock', '/time-clock/shifts', '/time-clock/shifts/payroll'],
      fixer: 'Read Shifts with hours and approval status (list_shifts): the Office team sees everyone\'s, anyone else only their own; pay is hidden from anyone who does not see money. Cannot clock anyone in or out or approve Shifts.',
    },
    {
      id: 'team-chat',
      name: 'Team Chat',
      what: 'Group chats for the team, by Job or topic. Fixer can be switched on in a chat to answer there.',
      pages: ['/chat/[[...id]]'],
      fixer: 'For someone asking inside BuildOS: read and post in the chats they belong to (list_team_chats, read_team_chat, post_team_chat). Someone texting Fixer cannot have it read team chats.',
    },
    {
      id: 'meetings',
      name: 'Meetings',
      what: 'Recorded in-person conversations of the Office team, among themselves or with a Client: record or upload under More, and BuildOS keeps the date, who was there, the Transcript and Fixer\'s short summary, linked to every Job and Lead discussed. Fixer turns a Meeting into to-dos, answers and schedule cards. Office team only; a signed Contract or Change Order outranks what was said.',
      pages: ['/meetings', '/meetings/[id]'],
      fixer: 'Search Meetings by words, or list the Meetings about a Job or Lead (search_meetings). Always say which Meeting and its date.',
    },
    {
      id: 'templates',
      name: 'Templates',
      what: 'Reusable templates: Job templates (a ready set of Schedule Items, Tasks and Selections the office puts on a new Job), Lead activity templates (follow-up steps), and document templates (standard wording).',
      pages: ['/templates', '/templates/[kind]/[id]'],
      fixer: 'List templates and read one in full (list_templates, get_template). Cannot apply a template to a Job or edit templates.',
    },
    {
      id: 'vendors',
      name: 'Vendors',
      what: 'Every outside company JDC works with, in one list, each one type: Subcontractor, Supplier, Equipment or Other. Each has a trade, contact, phone, email, license and insurance expiry.',
      pages: ['/vendors'],
      fixer: 'Look up Vendors by type, name or trade (list_vendors). Cannot add or edit a Vendor.',
    },
    {
      id: 'contacts',
      name: 'Contacts',
      what: 'People on Jobs, Clients and others, with phone, email and address. Crew use it to look up Client addresses and phone numbers.',
      pages: ['/contacts'],
      fixer: 'Look up Contacts by Job or name (list_contacts). Lead contact details come from get_lead. Cannot add or edit a Contact.',
    },
    {
      id: 'more',
      name: 'More (phone menu)',
      what: 'On a phone, the menu for everything not on the bottom tabs: Meetings, Templates, Vendors, Contacts, Owners View, Time Clock and the rest. Each person only sees what their permissions allow.',
      pages: ['/more'],
      fixer: 'Nothing to read here; send people straight to the page they want with navigate_to.',
    },
    {
      id: 'admin',
      name: 'Admin',
      what: 'Users, invites, permissions, Job tags and connected systems (QuickBooks, Microsoft). Office team only.',
      pages: ['/admin'],
      fixer: 'No Admin tools: Fixer cannot see or change users or permissions.',
    },
    {
      id: 'sign-in',
      name: 'Sign-in',
      what: 'Logging in, and the welcome page a new user reaches from their invite email.',
      pages: [],
      outsidePages: ['/login', '/welcome', '/auth/confirm'],
      fixer: 'None.',
    },
  ],
  whatsNew: [
    { date: '2026-12-10', text: 'Fixer: look up any tool\'s exact parameters before calling it (describe_tool); a refused call now comes back with the parameters it expected.' },
    { date: '2026-12-10', text: 'Estimate quantities are always whole numbers. Any decimal (541.33 SF, 18.28 SQ) is rounded UP when it is saved, by anyone, Fixer included.' },
    { date: '2026-12-10', text: 'Pick the Home photo on a Customer Page (open a photo in the builder, Use as Home photo), and Fixer can now add job-folder files to a Customer Page from chat and set the Home photo (change_customer_page add_job_file, set_home_photo).' },
    { date: '2026-12-10', text: 'Turn a Client\'s Customer Page tab off by hand (Proposal, Estimate, Documents or Updates): a switch on each tab in the builder, or ask Fixer (change_customer_page tab_off / tab_on).' },
    { date: '2026-12-10', text: 'The Client\'s Customer Page has an Estimate tab (shown Estimates and the Contract\'s Estimate, no line prices) instead of the "See the full estimate" link, and a real computer layout with the tabs across the top.' },
    { date: '2026-12-10', text: 'Draft with Fixer now runs on the full Fixer and can use the job folder: tell it which plans, renders or photos to use (e.g. "the plans from Dec 7th in the job folder") and it copies them into the draft (list_job_folder, add_job_file_to_draft). list_job_folder also works from chat.' },
    { date: '2026-12-10', text: 'Draft with Fixer in the Customer Page builder: drop in photos, renders or plans, pick an Estimate and write a few sentences, and Fixer lays out a draft Proposal for you to edit. It stays hidden until you show it, and Fixer never changes the Estimate (draft_proposal).' },
    { date: '2026-12-10', text: 'Build Proposals from pieces in the Customer Page builder: title and intro, photos and renders, video, floor plans, the Estimate (no line prices), an included / not included list and notes. Several per Lead (Option 1, Option 2); the Chosen one\'s Estimate is the one the Contract comes from.' },
    { date: '2026-12-10', text: 'Customer Page builder: add photos (from Daily Logs or uploaded) and files from the job folder (floor plans, PDFs, spec sheets). The Client opens or downloads them on the Documents tab; nothing goes on the page unless someone picks it. The Client page now shows the JDC logo.' },
    { date: '2026-12-10', text: 'Estimate Builder: an "Add to Customer Page" button puts the Estimate on the Client\'s Customer Page, hidden or shown, and shows or hides it later.' },
    { date: '2026-12-10', text: 'Customer Page builder: see everything that can go on the page, a live phone preview of what the Client sees, and drag items into order.' },
    { date: '2026-12-10', text: 'Fixer can change a Customer Page when someone in the office asks: show, hide, add or remove an item, mark the chosen Proposal (change_customer_page), and draft an Update that stays hidden until the office shows it (draft_customer_page_update).' },
    { date: '2026-12-10', text: 'The Client\'s Customer Page has a new look: a Home screen with a project photo and a "Needs you" card, and tabs for Proposal, Documents (sign the Contract and Change Orders) and Updates.' },
    { date: '2026-12-10', text: 'Customer Page tab on every Lead and Job: build what the Client sees on a computer, preview it on a phone. Jobs without a Lead now get a Customer Page, and an Estimate can be shown by itself with no line prices.' },
    { date: '2026-12-10', text: 'Fixer can now read Leads, Customer Pages, Proposals, Contracts, Selections, Templates, Vendors, Contacts, Documents and Time Clock Shifts (list_leads, get_lead, get_customer_page, list_proposals, list_contracts, list_selections, list_templates, get_template, list_vendors, list_contacts, list_documents, list_shifts). Read only for now.' },
    { date: '2026-12-10', text: 'Fixer can read this guide of what BuildOS can do (get_buildos_guide), and can open Meetings, Chat, Templates, Owners, Vendors and every other page.' },
    { date: '2026-12-09', text: 'Meetings: record or upload a Meeting under More.' },
    { date: '2026-12-07', text: 'Customer Page and online Contracts: the Client signs on their link.' },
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

/** BuildOS's production address, always accepted even when the app runs somewhere else. */
export const PROD_HOST = 'build-os-eight.vercel.app'

/** The hosts a link must be on to count as a BuildOS page: this app's own address and production. */
export function buildosHosts(): string[] {
  const hosts = new Set([PROD_HOST])
  const own = appUrl()
  if (own) {
    try { hosts.add(new URL(own).host.toLowerCase()) } catch { /* not a URL: ignore it */ }
  }
  return [...hosts]
}

/**
 * The in-app page a link in Fixer's reply points to, when Fixer wrote a BuildOS link instead
 * of calling navigate_to. Only links on a BuildOS host count, and only pages navigate_to could
 * open, so links for Clients (/c/..., /proposals/...) and pages BuildOS doesn't have are never
 * opened. A path stops at the first character a BuildOS page address never has, so Markdown
 * around a link (**, `, <>, _, quotes, a closing bracket) is left out.
 */
export function inAppLinkIn(reply: string, guide: BuildosGuide = BUILDOS_GUIDE): string | null {
  const hosts = new Set(buildosHosts())
  const patterns = navigableRoutes(guide)
    .filter(r => r !== '/')
    .map(r => new RegExp('^' + r.replace(/\{\w+\}/g, '[^/]+') + '$'))
  for (const match of reply.matchAll(/https?:\/\/([a-z0-9.-]+(?::\d+)?)(\/[a-z0-9\-/]*)?/gi)) {
    if (!hosts.has(match[1].toLowerCase())) continue
    const path = (match[2] ?? '').replace(/\/+$/, '')
    if (path && patterns.some(p => p.test(path))) return path
  }
  return null
}
