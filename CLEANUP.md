# Cleanup list

Agreed during the 2026-12-04 grilling session with August. Nothing in "To build" exists yet.

## Permission rules (August, 2026-12-04)

- **Crew** (Kevin, Cane, Chad, Xander): see Jobs, all Daily Logs, Vendors, Selections *without prices*, client addresses and phones. Never see Leads, Estimates, Proposals, money, or anyone's pay — not even their own rate. Clock in/out only. Can edit their own Daily Logs; cannot delete anything.
- **Office team** (August, Lisa, Jason, Evelyn): see everything, including the Owners page. Everyone except Jason can delete. Jason is "office, no delete": admin access with deleting blocked, so he can't remove things by mistake.

## Done 2026-12-04

- Crew no longer receive any pay rate or labor cost from the time clock (API and page).
- Crew delete rights removed on every module.
- Xander can see Vendors (the rest of the crew already could).
- Lisa is a full admin.
- Cane's unused test account `canejenkis08@gmail.com` deleted; his real account is `canejenkins08@gmail.com`.
- "Office, no delete" level built (admin without admin delete) and applied to Jason.

## To build

1. **Lead and Job stay intertwined.** Estimates and Proposals (including Proposal Pages) are shared between a Lead and its Job: a change or delete shows in both places. A Lead that has a Job cannot be deleted; a Job is only deleted deliberately, from the Job itself. (Today a Lead delete removes its estimates and proposal pages, and the Job survives with its link emptied.)
2. **Hide Selection prices from crew**, then give all crew Selections access. Today no Selection screen hides prices from anyone.
