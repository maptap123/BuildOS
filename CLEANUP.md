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

## To build

1. **Lead and Job stay intertwined.** Estimates and Proposals (including Proposal Pages) are shared between a Lead and its Job: a change or delete shows in both places. A Lead that has a Job cannot be deleted; a Job is only deleted deliberately, from the Job itself. (Today a Lead delete removes its estimates and proposal pages, and the Job survives with its link emptied.)
2. **Check whether Fixer's estimate review step is actually running.** The code that is meant to open a "review window" each time Fixer works in the estimate builder (`/api/estimate-lines/proposals/session`) is never called, so the safety check it switches on in `/api/agent` may never be active. Found in the 2026-12-04 unused-code sweep.

## File and code cleanup (2026-12-04)

- BuilderTrend backup moved out of the code to `Documents\BuilderTrend Backup` (export, importer scripts, re-import runbook, saved BT login), with a zipped copy (no login) in the company OneDrive under `August's BuildOS`. The two older BT export copies were deleted.
- Deleted: May setup leftovers, old screenshots, outdated plan documents (launch plan, roadmap, mobile plan, smoke-test results, QuickBooks sandbox note), unused starter images, one-time test scripts, unused code (old job list parts, duplicate permissions check, duplicate styles, unused helpers), the unused weather and QuickBooks status addresses, and three unused packages.
- Kept on purpose: `scripts/proposal-page.ts` (writes customer Proposal Pages), the QuickBooks and Fixer test sets, the Fixer privacy tests, the money-path browser tests, and the SharePoint "sync estimates" address.
