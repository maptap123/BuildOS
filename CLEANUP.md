# Cleanup list

Agreed during the 2026-12-04 grilling session with August. Nothing in "To build" exists yet.

## Permission rules (August, 2026-12-04)

- **Crew** (Kevin, Cane, Chad, Xander): see Jobs, all Daily Logs, Vendors, Selections (prices included), client addresses and phones. Never see Leads, Estimates, Proposals, money, or anyone's pay — not even their own rate. Clock in/out only. Can edit their own Daily Logs; cannot delete anything.
- **Office team** (August, Lisa, Jason, Evelyn): see everything, including the Owners page. Everyone except Jason can delete. Jason is "office, no delete": admin access with deleting blocked, so he can't remove things by mistake.

## Done 2026-12-04

- Crew no longer receive any pay rate or labor cost from the time clock (API and page).
- Crew delete rights removed on every module.
- Xander can see Vendors (the rest of the crew already could).
- Lisa is a full admin.
- All crew can see Selections, prices included.
- Cane's unused test account `canejenkis08@gmail.com` deleted; his real account is `canejenkins08@gmail.com`.
- "Office, no delete" level built (admin without admin delete) and applied to Jason.
- Crew money sweep: the Job page no longer sends crew the QuickBooks balance (it rode along in the connected-systems data); crew can no longer open Leads (Job edit rights used to let them in); change-order print pages need Budget; a crew member's own shift no longer returns their pay rate; Selections show crew client prices but not JDC's cost; Fixer's QuickBooks change tools need Finance.

## To build

1. **DONE 2026-12-04 — Lead and Job stay intertwined.** Estimates and Proposals (including Proposal Pages) are shared between a Lead and its Job: a change or delete shows in both places. A Lead that has a Job cannot be deleted; a Job is only deleted deliberately, from the Job itself. (Today a Lead delete removes its estimates and proposal pages, and the Job survives with its link emptied.)
2. **DONE 2026-12-04 — Fixer's estimate review step.** It was not running outside the builder; Fixer now only ever proposes lines, on every path. The code that is meant to open a "review window" each time Fixer works in the estimate builder (`/api/estimate-lines/proposals/session`) is never called, so the safety check it switches on in `/api/agent` may never be active. Found in the 2026-12-04 unused-code sweep.

## Roadmap (agreed 2026-12-04, second grilling session — nothing started)

BuilderTrend has been unused for a month; everyone works only in BuildOS. "Great" now means fewer surprises and less friction, not BuilderTrend parity. Work in this order:

1. **Reliability.** Add Sentry through the Vercel Marketplace (August has agreed to its terms; no separate account for him). Test chat push notifications on real phones. Do the pending VPS reboot and fix the Twilio Voice webhook. Alongside: a **usage study**, a month of real usage data (who logs in, pages nobody opens, hand-corrected shifts, tasks never closed, skipped daily logs), turned into a short friction list. No feedback button: August says the team would not use one.
2. **The two "To build" items above** (Lead/Job intertwined; Fixer estimate review step).
3. **Customer Page + online Contracts.** One private link per Job, no login ever (see `docs/adr/0001-customers-never-log-in.md`), grown out of today's Proposal Page. The Contract is generated from the accepted Estimate plus JDC's existing contract wording: find past contracts in SharePoint, or ask Fixer. The Homeowner ticks an e-sign consent box, types their name and draws a signature; August, Lisa or Jason countersign; both sides get a signed PDF by email, a copy is saved to the Job, and the contract amount locks on the Job. August should have his lawyer read the wording once.
4. **On the Customer Page next:** Change Orders signed the same way (today it is a single approve button); progress photos only when the office marks them "share with Homeowner"; Selections.
5. **Whatever the usage study finds.**

Settled "no"s: no customer login, ever. No invoicing in BuildOS (invoices and payments stay in QuickBooks). No deposit button (customers mail checks). No feedback button. No other new features for now. The bigger QuickBooks/books review waits; the ~71 ambiguous QB customers are skipped too (2026-12-07). A repeat customer gets a new Customer Page per Job.

## Roadmap progress (2026-12-04)

- Sentry: live (Vercel Marketplace, free Developer plan); test error received.
- Twilio Voice: callers to (833) 408-7055 hear "text only, call the office at 812-637-2684". August confirmed it works.
- Chat push notifications on phones: August confirmed working.
- VPS rebooted; Fixer, texting and the BuildOS connection came back on their own.
- Usage study: docs/usage-study-2026-12.md. Contract wording: docs/contract-wording-source.md (with questions for the lawyer).
- Deleted Jobs go to a 30-day Trash (/jobs/trash), restorable; a daily cron deletes them for good after 30 days (August, 2026-12-04).
- Money and pay no longer reach crew: Job page QuickBooks balance, Leads pages, change-order print, own shift rates, Selections "our cost", Fixer QuickBooks tools.
- Leads Kilby and Schleicher: left as they are on purpose (not high value).
- Crew see Selections client prices and allowances only, never JDC's cost (August confirmed 2026-12-05).
- Contract wording: August calls the current paper contract good for now; lawyer review not pursued (2026-12-05).
- "No daily log yet" alerts removed for every job (August, 2026-12-07): the weekday 4pm job is gone and the 882 unread ones were marked read. Nothing replaces them.
- The ~71 unmatched QuickBooks customers (mostly old, finished jobs): skipped (August, 2026-12-07).
- Stopped on the VPS (2026-12-05), set not to restart: the looping privacy dispatch helper, and the phone message intake (August dropped that idea, team chat in BuildOS replaces it). Files kept.

## Customer Page + Contract decisions (August, 2026-12-07)

- One link per Job for its whole life: the Proposal link becomes the Customer Page.
- Signing the Contract is how the Homeowner accepts the Estimate (one step). E-sign consent box, typed name, drawn signature. Room for two Homeowners; one signature is enough.
- JDC side: Lisa Cox's signature is already on the Contract, as a handwriting-style font. Nobody countersigns by hand.
- On signing: signed PDF emailed to the Homeowner and saved to the Job, the Job's contract amount locks, and a message posts in the Office team chat. No bell, no email to staff.
- Payment Schedule: office enters how many payments; $500 deposit first, the rest split evenly in whole dollars, leftover cents on the last. Any amount can be edited. Standard wording: "upon execution of the contract", "when ordering materials", then "when project begins", "when drywall is finished", last "balance upon substantial completion, plus any agreed upon extras". Editable per Contract.
- Office can edit until the Homeowner signs; then it is locked.
- Same contract wording for every state.

## Customer Page as a dashboard (August, 2026-12-07, after seeing the contract)

- One link per Lead/Job for everything. Existing Proposal Page links keep working and open the Customer Page; from now on only the one link is sent.
- Proposal options: each option is tied to its Estimate. The office marks which option the Homeowner chose.
- Nothing on the page changes on its own: the office can show, hide, remove or add any item (an unchosen option is hidden only when the office hides it).
- Updates: the office posts roughly weekly about bigger news, optionally with photos picked from Daily Logs.
- A "Customer Page" section on the Lead and the Job lists every item with Show / Hide / Remove and Add. The Contract starts hidden; showing it replaces "Mark as sent".
- "Needs your attention" appears by itself when a shown item waits on the Homeowner (a Contract to sign; later Change Orders).
- Every change asks "Email the customer?" with a ready-made message the office can edit first. Sent from customerservice@jdcremodeling.com (needs Mail.Send on the BuildOS Azure app; until then, "Copy link").
- Homeowner comments: on Proposals only.
- The page stays open after the Job ends, until the office turns the link off or makes a new one.

## Customer Page built (2026-12-07)

- Homeowner page at `/c/<token>`; "Customer Page" panel on the Lead and the Job (office only, leads permission; contract items need estimate edit rights).
- Old `/p/` links open the Customer Page once something is shown on it; an empty page (made just by opening the Lead) leaves already-sent links alone.
- Hiding or removing an unsigned Contract withdraws it from signing everywhere (its Estimate goes back to draft). "Make a new link" also replaces the proposal links.
- Email: the "Email the customer?" prompt offers Copy message / Copy link until `CUSTOMER_EMAIL_ENABLED=1` is set in Vercel, which needs Mail.Send granted on the BuildOS Azure app first.
- Rosie Swanson-Hall: Customer Page made, both options shown and tied to their Estimates, Option 2 chosen, her draft Contract added hidden.

## Change Orders signed online (2026-12-08, roadmap step 4)

- Change Orders go on the Customer Page like the Contract: "Add to page" lists the Job's Change Orders (added hidden); Show offers it for signing (a draft becomes submitted) and adds "Sign change order CO-001: …" to "Needs your attention". Needs estimate edit rights, like the Contract.
- The Homeowner signs the same way as the Contract (e-sign consent, typed name, drawn signature; room for two). The card shows the contract price before, this change, and the new price. JDC's side carries the Contract's signer (Lisa Cox).
- Wording (src/lib/changeOrders/wording.ts): it changes the signed Contract; an addition is added to the final balance payment (matching the Contract's "plus any agreed upon extras"), a deduction taken off it; all other terms stay the same. Not lawyer-reviewed, like the Contract.
- On signing: approved and frozen in the database (can't be edited, or deleted except with its whole Job), PDF saved to the Job's Documents under "Change Orders", emailed to the Homeowner (waits on Mail.Send like the Contract), message in the Office chat. No bell.
- "I don't want this change": tells the Office chat; the card says they declined and still lets them sign. Hide then Show to offer it again.
- Hidden on the page = can't be signed anywhere, including the Change Order's own older /co link; a shown one's /co link opens the Customer Page. A Change Order not on any Customer Page signs on its /co link the same way (the old Approve button without a signature is gone).
- Signing is refused if the office edited the Change Order after the Homeowner opened the page ("please reload and review again").
- Fixer and office lists no longer load the drawn signatures (src/lib/changeOrders/columns.ts).

## File and code cleanup (2026-12-04)

- BuilderTrend backup moved out of the code to `Documents\BuilderTrend Backup` (export, importer scripts, re-import runbook, saved BT login), with a zipped copy (no login) in the company OneDrive under `August's BuildOS`. The two older BT export copies were deleted.
- Deleted: May setup leftovers, old screenshots, outdated plan documents (launch plan, roadmap, mobile plan, smoke-test results, QuickBooks sandbox note), unused starter images, one-time test scripts, unused code (old job list parts, duplicate permissions check, duplicate styles, unused helpers), the unused weather and QuickBooks status addresses, and three unused packages.
- Kept on purpose: `scripts/proposal-page.ts` (writes customer Proposal Pages), the QuickBooks and Fixer test sets, the Fixer privacy tests, the money-path browser tests, and the SharePoint "sync estimates" address.

## Codebase cleanup plan (August, 2026-12-09 grilling session)

Goal: rework the code to good practice (shared glossary, deep modules, tests first, decision records) without changing what anyone sees, except fixing things that are actually broken. Work happens on `cleanup/*` branches; nothing goes live until August approves each step.

Order:
1. **Quick checks (Vitest).** Move the existing `node:assert` scripts in; write money and time math checks first.
2. **One estimate money module.** Line and estimate totals are computed about 10 ways (some from stored `unit_cost`, some from labor+material+sub). One pure module, used everywhere, with tests.
3. **One "who can see what" module.** Permission checks exist in 8 styles across about 90 routes; crew money hiding sits in at least 4 places. One rule: Office team sees money, Crew never. Jason's office-no-delete is unchanged.
4. **Generated database types**, so the code is checked against the real tables.
5. **One Fixer tool registry.** `executeTool` in `src/lib/hermes/tools.ts` is dead code; the schemas and `/api/agent` switch drift apart (`navigate_to` returns "Unknown tool"). Rename internal Hermes names to Fixer; `/api/hermes/*` routes and `HERMES_*` env vars stay (ADR 0002).
6. **Screens, one area at a time, busiest first:** jobs, estimates, leads, time clock, schedule, then the rest. Screen text follows GLOSSARY.md: "proposal page" → Proposal (opened from the Customer Page), estimate printout titled Estimate, schedule "phase" → Schedule Item, "Claude"/"Hermes" → Fixer.

Rules: real breakage gets fixed and listed (Fixer `navigate_to`; the two Fixer test scripts pointing at a missing `privacy-delivery` route; Fixer's `read_estimate_lines` and `change_estimate_line` tools in `/api/agent` call database functions `read_fixer_estimate_lines` / `change_fixer_estimate_line` that do not exist and never did, so both always fail — found by the database types, 2026-12-09). Database names stay for now (ADR 0002). Crew-facing areas (time clock, daily logs) get a phone click-through by August before going live; office-only areas go on Claude's checks.

## Cleanup progress (2026-12-09, branch `cleanup/foundations`, not live)

- Step 1 done: Vitest (`npm test`).
- Step 2 done: `src/lib/estimates/totals.ts` is the only estimate money math.
- Step 3 done: `src/lib/access/` is the only permission and money-visibility rule. Left as is: the estimate delete rule and the time-clock "no row = allowed" default (both depend on whether a permission row exists).
- Step 4 done: generated `src/types/database.ts`; every Supabase client is typed.
- Steps 1-5 LIVE 2026-12-09 16:10 (main d79c813), after a 42-check crew/office comparison against the old live app showed 0 differences.
- Step 5 done: one Fixer tool registry in `src/lib/fixer/tools/`; `src/lib/hermes` → `src/lib/fixer`, `HermesChatPanel` → `FixerChatPanel`; `navigate_to` works. Deleted two Fixer test scripts for the removed answer-by-text flow.

Open decisions:
- **Fixer editing existing estimate lines: BUILT 2026-12-09** (August chose direct edits on explicit instruction). Migration `20261209170000_fixer_edits_estimate_lines.sql` (applied live): `read_fixer_estimate_lines`, `change_fixer_estimate_line`, audit table `fixer_line_changes`. The database refuses a change unless the quoted instruction appears in the user's message, the line is unchanged since it was read, the estimate is not locked, and only quantity/markup/notes/allowance change (delete refused while a Selections allowance points at the line). The server derives the operation ID so retries apply once. Test: `npm run test:fixer:line-edits`.
- **Privacy review subsystem: REMOVED 2026-12-09** (August). It had handled 2 requests ever (last 2026-11-11); its SMS approval listener was never publicly routed. Deleted the `/api/hermes/{approval-sms,privacy-dispatch,privacy-requests,privacy-tools,privacy-worker}` routes, `employeePrivacy.ts`, `employeeTools.ts` and their tests. VPS containers `buildos-approval-sms`, `buildos-privacy-worker`, `buildos-privacy-dispatch` stopped with restart=no; `/opt/buildos-privacy-transport` and `/etc/buildos-privacy` kept. Database tables `fixer_privacy_*`, `fixer_employee_*` and their functions are still there (empty apart from 2 old requests); drop them in a later migration if nobody misses the feature.
- `find_comparable_estimates` with no matches still tells Fixer to price "from market rates" and mark lines source "market", which conflicts with "Fixer never names lines".
- The VPS gateway keeps its own tool list; `navigate_to` works in BuildOS now but Fixer only uses it if the gateway offers it.

### Step 6a: Jobs (2026-12-10, branch cleanup/jobs)
- One status list (`src/lib/jobs/status.ts`) for every job screen and the edit route.
- One write rule for creating and editing jobs (`src/lib/jobs/fields.ts`): only job fields,
  money only for budget editors, valid status, a name.
- One safe text search (`src/lib/supabase/search.ts` `ilikeAny`) for /api/jobs, the cost book
  and the Fixer search tools.
- One filter hook for the desktop job panel and phone job picker (`useJobListFilters`).
- New job numbers come from `next_job_number()` in the database (migration live 2026-12-10).
- Real fixes:
  - city search only matched the end of a city
  - a comma in a search crashed it (500)
  - crew could save a contract amount when creating a job, and saw the money boxes when editing
  - job numbers would repeat after a trash purge
  - archived jobs showed "Lead" in the header chip
  - warranty jobs showed "Lead" on the edit page
- Wording: "Daily Logs" on the job page; "client", not "homeowner", in the QuickBooks setup and call buttons.
- Still to do in this area: the job page's proposal pages card moves when Proposal/Customer Page is reached.
