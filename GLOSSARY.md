# Glossary

The shared language of JDC's business and BuildOS. Terms are added as they are settled.

**Client**
The paying party for a Lead and its Job, usually the homeowner.
_Avoid_: customer (except in "Customer Page"); "Homeowner" is acceptable in speech and in contract wording

**Lead**
A pre-sale opportunity, and the permanent sales record. When it becomes a Job the two stay linked, and the Lead's Estimates and Proposals are shared with the Job, not copied.

**Job**
The work record for a project JDC is performing. Created from a Lead and linked to it.

**Estimate**
The numbers for a Lead or Job: Lines with cost, markup and price, grouped into Phases. Built by staff; its printout and shared link are still the Estimate. Can be shown on the Customer Page by itself or inside a Proposal. The Client always sees it the same way: each line's cost code, description, quantity and unit under its Phase, with no line prices, only the one total.
_Avoid_: proposal (for the printout or link of the numbers)

**Phase**
A group of Estimate or Budget lines, named after its cost code division (for example "02 Tear-Out and Demolition").
_Avoid_: using "phase" for anything on the schedule

**Schedule Item**
A block of work on a Job's schedule, with dates and assignees.
_Avoid_: phase

**Proposal**
The final Client-facing package for deciding whether to move forward: renders and photos, with the Estimate and floor plans attached. Built by the office inside the Customer Page (Fixer can draft one from what the office gives it) and lives there; it is not a separate page and has no link of its own. A Lead can have several (Option 1, Option 2). A separate thing from the Estimate, though people sometimes say "proposal" when they mean estimate.
_Avoid_: proposal page

**Customer Page**
The single private link a Client keeps for one Lead and the Job that grows from it: a small dashboard of their project. It holds the Proposal options, the Contract to sign, an "action needed" notice, and Updates; later Change Orders and Selections. The office decides what is on it: every item can be shown, hidden, removed or added, by hand or by telling Fixer to, and nothing appears or disappears on its own. Every Lead has one from the start, and its Job keeps that same one; a Job created without a Lead gets its own. A repeat customer gets a new one for each Job. In BuildOS it is its own tab on the Lead and the Job, where the office builds what the Client sees from what is already in the Lead or Job. Clients never log in to BuildOS.
_Avoid_: Proposal Page (the old name, from when it only held the Proposal), portal, dashboard (fine in speech, but the thing is the Customer Page)

**Update**
A post the office puts on the Customer Page, usually once a week, about the bigger news on the Job, with optional photos chosen by hand (for example from Daily Logs). Daily Log photos never reach the Client unless the office picks them for an Update.

**Contract**
The signed agreement for a Job: JDC's standard contract wording plus the accepted Estimate, price and Payment Schedule. The Client signs it on the Customer Page, and signing it is how they accept the Estimate. It comes already signed for JDC by Lisa Cox, so it is complete the moment one Client signs (room for two, one is enough). Once signed it cannot be edited; changes go through Change Orders.
_Avoid_: countersign (nobody at JDC signs by hand)

**Payment Schedule**
The agreed list of payments on a Contract, each an amount and a "when". Starts with a deposit (usually $500 upon execution) and ends with the balance upon substantial completion. Set per Contract by choosing how many payments; the rest of the price is split evenly. An agreement only: invoices and payments stay in QuickBooks.

**Budget**
The internal spend plan for a Job.

**Change Order**
Added or changed work after the Contract. Signed by the Client the same way as the Contract.

**Daily Log**
A daily field update for a Job, usually with photos.

**Crew**
JDC's field workers. Currently Kevin, Kane, Chad and Xander: they clock in and out, write Daily Logs, check Selections, and look up client addresses and phone numbers.

**Office team**
The people who use BuildOS in depth: August, Lisa, Jason and Evelyn.

**Vendor**
Any outside company JDC works with, kept in one list. Every Vendor is one type: Subcontractor, Supplier, Equipment or Other.

**Subcontractor** (casual: sub)
A Vendor that performs a trade on the Job.

**Supplier**
A Vendor that provides materials.

**Fixer**
The AI assistant that users see and talk to. It runs on a VPS and is powered by the Hermes agent; "Hermes" is only the underlying software and the legacy name still used in code. Fixer can read everything in BuildOS and acts when someone on the Office team tells it to. Use "Fixer" everywhere people read it.

**Meeting**
A recorded in-person conversation of the Office team, among themselves or with a Client, kept permanently: its date, who was there, its Transcript, and a short summary written by Fixer. One Meeting often covers several Jobs and Leads, and is linked to each one it discusses. Only the Office team can see Meetings, directly or through Fixer. Fixer treats a Meeting as what was said, not what was agreed: a signed Contract or Change Order outranks it.
_Avoid_: memory (Fixer searching Meetings is not a separate thing), notes (that's a Lead timeline entry)

**Transcript**
The word-for-word text of a Meeting, with who said what.
_Avoid_: transcription (the act, not the text)

**BuilderTrend** (casual: BT)
The system JDC used before BuildOS. Its data has been copied into BuildOS. No longer used: JDC has run only on BuildOS since early November 2026.

## Flagged ambiguities

- **Estimate vs Proposal** are sometimes used loosely for each other in speech; they are distinct things (numbers vs. Client package). A printout of the numbers is an Estimate.
- **Books / QuickBooks**: how JDC's accounting is organized is acknowledged to be messy and needs its own review. Terms for actuals and billings are deliberately not defined yet.
