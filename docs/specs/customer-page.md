# Spec: Customer Page (one link per project)

Status: built 2026-12-07 (not yet deployed). Public page `/c/<token>`; office panel on the Lead and Job; tests in tests/customer-page.spec.ts and src/lib/customerPages/view.test.ts.
Agreed with August, 2026-12-07. Vocabulary follows GLOSSARY.md; respects docs/adr/0001-customers-never-log-in.md.

## Problem Statement

A Homeowner currently gets a separate link for every thing JDC shows them: one per Proposal option (Rosie Swanson-Hall has two, Option 1 and Option 2) and a third, different address for the Estimate and Contract. Nothing ties them together, the Homeowner can't tell what JDC is waiting on them for, and there is nowhere to show progress once the Job starts. On the office side, there is no single place to see or control what a Homeowner can see; the "Send" button looked like it would send something but only changed a status, and older Estimates had no customer link at all, so the office couldn't tell what (if anything) had reached the customer.

## Solution

Every Lead (and the Job it becomes) has one Customer Page: a small private dashboard the Homeowner opens with one link, no login. It shows the Proposal options the office has chosen to show, the Contract to sign (and later the signed PDF), a "Needs your attention" notice when something shown is waiting on them, and Updates the office posts (roughly weekly, with photos picked by hand, for example from Daily Logs). Old Proposal Page links keep working and open the Customer Page.

In BuildOS, the Lead and the Job each have a "Customer Page" section that lists exactly what the Homeowner sees. Every item can be shown, hidden, removed or added; nothing appears or disappears on its own. The office marks which option the Homeowner chose. After every change BuildOS asks "Email the customer?" with a ready-made, editable message sent from customerservice@jdcremodeling.com; until sending is allowed, it offers "Copy link" instead.

## User Stories

1. As a Homeowner, I want one link for my whole project, so that I never have to find the right link again.
2. As a Homeowner, I want the link to open without a login or password, so that I can see my project from any phone.
3. As a Homeowner, I want to see every Proposal option JDC has shown me on that one page, so that I can compare them side by side.
4. As a Homeowner, I want each option to show its pictures, plans and price the way JDC designed it, so that the page feels like the proposal I was shown.
5. As a Homeowner, I want to leave comments on a Proposal, so that I can ask questions about a specific part.
6. As a Homeowner, I want a clear "Needs your attention" notice at the top when JDC is waiting on me, so that I know there is something to do.
7. As a Homeowner, I want the notice to tell me exactly what to do ("Sign your contract"), so that I am not left guessing.
8. As a Homeowner, I want to read my Contract on the page, with the Payment Schedule and JDC's signature, so that I know what I am agreeing to.
9. As a Homeowner, I want to sign the Contract on my phone with my finger, so that I don't need to print or scan anything.
10. As a Homeowner, I want a second owner (my spouse) to be able to sign too, without it being required, so that we can both sign if we want.
11. As a Homeowner, I want the notice to go away once I've signed, so that I know I'm done.
12. As a Homeowner, I want to download my signed Contract as a PDF from the page at any time, so that I have my own copy.
13. As a Homeowner, I want to see Updates from JDC, newest first, so that I know how my project is going.
14. As a Homeowner, I want Updates to include photos, so that I can see the progress.
15. As a Homeowner, I want my old Proposal links to still work, so that the link I bookmarked or got by text doesn't break.
16. As a Homeowner, I want an email when JDC posts something new (if JDC chooses to send one), so that I don't have to keep checking.
17. As a Homeowner, I want the page to stay available after the Job is finished, so that I can find my Contract and photos later for warranty questions.
18. As a Homeowner with a second project, I want a separate page for the new Job, so that the two projects don't get mixed up.
19. As an office team member, I want a Customer Page section on the Lead, so that I can build what the Homeowner sees before the Job exists.
20. As an office team member, I want the same Customer Page section on the Job, so that I can keep posting once work starts.
21. As an office team member, I want that section to list exactly what the Homeowner currently sees, so that I'm never surprised by what reached them.
22. As an office team member, I want to show or hide any item with one click, so that I control the page completely.
23. As an office team member, I want to remove an item from the page, so that mistakes can be cleaned up.
24. As an office team member, I want an "Add" button for a Proposal, the Contract or an Update, so that I can put anything on the page.
25. As an office team member, I want nothing on the page to appear or disappear on its own, so that I'm always the one deciding.
26. As an office team member, I want each Proposal option tied to its Estimate, so that the right Contract is made when the Homeowner picks one.
27. As an office team member, I want to mark which option the Homeowner chose, so that BuildOS knows which Estimate the Contract comes from.
28. As an office team member, I want the chosen option to stay visible and the others to stay as they are until I hide them, so that the page only changes when I decide.
29. As an office team member, I want the Contract to start hidden, so that the Homeowner doesn't see it until I've checked it.
30. As an office team member, I want showing the Contract to be the step that offers it for signing, so that there is no separate confusing "Send" step.
31. As an office team member, I want to write an Update with a short note, so that I can tell the Homeowner what happened this week.
32. As an office team member, I want to attach photos to an Update by uploading them, so that I can share pictures from my phone.
33. As an office team member, I want to pick photos from the Job's Daily Logs for an Update, so that I can reuse what the crew already took.
34. As an office team member, I want Daily Log photos never to reach the Homeowner unless I pick them, so that work-in-progress mess stays private.
35. As an office team member, I want to edit or hide an Update after posting it, so that I can fix mistakes.
36. As an office team member, I want BuildOS to ask "Email the customer?" after every change I make, so that I decide each time whether they hear about it.
37. As an office team member, I want a ready-made email message I can edit before it sends, so that it's quick but still sounds right.
38. As an office team member, I want the email to come from customerservice@jdcremodeling.com, so that replies land in the shared inbox we watch.
39. As an office team member, I want a "Copy link" option when email can't be sent, so that I can text the link myself.
40. As an office team member, I want to see when the Homeowner last opened the page, so that I know whether they've seen it.
41. As an office team member, I want to turn the link off or make a new one, so that a leaked link can be stopped.
42. As an office team member, I want the Office chat to tell us when a Contract is signed, so that the whole team knows right away (already built; must keep working).
43. As an office team member, I want Rosie Swanson-Hall's existing two options to move onto her Customer Page, connected to their Estimates, so that her project works the new way.
44. As an owner (August), I want only office team members to manage Customer Pages, so that crew can't change what customers see.
45. As a crew member, I want my Daily Log photos to stay internal unless the office picks them, so that I can photograph freely.

## Implementation Decisions

- **One Customer Page per Lead, carried to its Job.** A new Customer Page record belongs to a Lead (and is linked to the Job when one exists, the same way Estimates and Proposal Pages are shared between a Lead and its Job). It holds the public token (long, unguessable, can be replaced), a link-enabled flag, and view tracking (count, last opened). Existing Proposal Page tokens resolve to their Lead's Customer Page.
- **Items with visibility.** What appears on the page is a list of items, each with a kind (Proposal, Contract, Update), a reference to the underlying record, a shown/hidden flag and an order. "Remove" takes an item off the page; it does not delete the Proposal Page, Estimate or Contract behind it. Nothing changes an item's visibility except an office action. The one derived element is the "Needs your attention" notice: computed from shown items that wait on the Homeowner (today: a shown, unsigned Contract).
- **Proposal options.** Proposal Pages gain a required link to their Estimate (the column already exists and is unused). The office marks one option as "chosen" on the Customer Page; that decides which Estimate's Contract the page offers. Marking a choice does not hide the others.
- **Contract.** The existing Contracts module (one Contract per Estimate, pre-signed for JDC by Lisa Cox, price lock, signed PDF filed to the Job, Office chat message) is reused unchanged. Its signing surface moves from the Estimate's client link onto the Customer Page. The Contract item starts hidden; showing it replaces "Mark as sent" as the step that opens it for signing (the Estimate is moved to sent at that moment). The Estimate's own client link keeps working for anything already shared.
- **Updates.** New Update records: Customer Page, body text, posted by, posted at, shown flag, and an ordered list of photos. A photo is either an upload (stored privately, served through the Customer Page by token) or a reference to an existing Daily Log photo; picking a Daily Log photo shares only that photo. Updates can be edited and hidden after posting.
- **Customer email on every change.** Every office change to a Customer Page (show/hide, add, chosen option, new or edited Update, Contract shown) ends with a prompt: "Email the customer?" with a generated, editable subject and message containing the Customer Page link. Sending goes through Microsoft Graph as customerservice@jdcremodeling.com. Until the BuildOS Azure app has the Mail.Send permission, the prompt shows "Copy link" instead of a send button. Each send is recorded (when, to whom, what) on the Customer Page.
- **Customer-facing page.** A single public route renders the Customer Page by token: header with the project name, the attention notice, shown Proposals (the existing Claude-written HTML with its comment layer, embedded so comments keep working), the Contract (sign form, then the signed state and PDF download), and Updates newest first. Comments stay limited to Proposals.
- **Office section.** A "Customer Page" panel on both the Lead and the Job shows the same items as the customer sees them, with Show / Hide / Remove, "Mark chosen" on Proposals, Add (Proposal, Contract, Update), the link (copy, preview, turn off, replace) and last-opened time. Permission: office team only (the existing leads permission for Lead-side, budget/admin for Contract actions); crew never.
- **Old links.** The old Proposal Page route and the Estimate client route keep answering; Proposal Page links open the Customer Page.
- **No logins, ever** (ADR 0001). No customer accounts, no portal, no invoicing, no deposit button.
- **Migration of Rosie Swanson-Hall's Lead:** create her Customer Page, attach both Proposal Pages as shown items, link Option 1 / Option 2 to the matching Estimates, mark Option 2 chosen, add her existing draft Contract as a hidden item.

## Testing Decisions

- **Good tests check what a person would see or get, not how the code is arranged:** what the Homeowner's page shows for a given set of office actions, what gets stored when they sign, and what each old link opens.
- **Main seam: one end-to-end browser test of the real flow**, in the style of the existing money-path tests (which seed their own `[TEST]` Lead with the service-role client, drive the public token page, assert on the database, and delete everything they created). It plays both sides:
  - office: seed a Lead with two Proposal options and their Estimates, mark Option 2 chosen, hide Option 1, show the Contract, post an Update with one photo picked from a Daily Log;
  - Homeowner: open the single link; Option 1 absent; Option 2, the Contract and the "Needs your attention" notice present; the Update and its photo present; sign; the notice is gone and the signed PDF downloads;
  - an old Proposal Page link opens the same Customer Page;
  - every office change produces the "Email the customer?" prompt (sending stubbed until Mail.Send is granted);
  - the Office chat post is redirected away from the real Office chat during tests (the existing chat-name override).
- **One small rule test** on the "what the Homeowner may see" function: hidden items never appear, the attention notice counts only shown items, an unpicked Daily Log photo never appears.
- **Prior art:** the money-path specs (estimate accept → job, change order, bill approve) and the contract signing flow verified by hand on 2026-12-07 (two-owner signing, odd-cent Payment Schedule, price and Contract locks, refused second signature).

## Out of Scope

- ~~Change Orders signed on the Customer Page~~: built 2026-12-08, see CLEANUP.md "Change Orders signed online".
- Selections on the Customer Page.
- Text-message notifications to Homeowners (the Fixer number is text-only and replies go to Fixer).
- Homeowner comments on anything other than Proposals.
- Customer logins, portal, invoicing, deposit or payment buttons (settled "no"s).
- Lawyer review of the contract wording (August: good for now).

## Further Notes

- Email depends on one Microsoft 365 admin action by August: grant the BuildOS Azure app the Mail.Send application permission (with admin consent). Until then everything works except the send button, which falls back to "Copy link".
- The signed PDF email built on 2026-12-07 uses the same sender and fallback and should share the email code with this feature.
- Every Estimate now gets a client link token on creation (backfilled 2026-12-07); "Send" was relabelled "Mark as sent" as a stopgap and disappears once showing the Contract on the Customer Page replaces it.
- Decision record: CLEANUP.md, "Customer Page as a dashboard (August, 2026-12-07)"; vocabulary: GLOSSARY.md (Customer Page, Update, Contract, Payment Schedule).
