# Contract wording source (prep for Roadmap step 3: Customer Page + online Contracts)

Research done 2026-12-04, read-only. Nothing in SharePoint, the database or the code was changed.
This file only records JDC's existing paper wording so the online Contract can be built from it.
It is not legal advice: the "For the lawyer" section lists questions for August's lawyer, not answers.

## 1. Where the wording came from

JDC has one standard homeowner contract, a one-page "Construction Contract Proposal". The same wording
appears in every 2026 job contract found (about 30 files, January to September 2026), with only the
names, address, price and payment schedule changed.

| File | Location | Date | Notes |
|---|---|---|---|
| **JDC Blank Contract.pdf** (chosen master) | SharePoint `Documents` site, `Shared Documents/JDC/Forms/Sales/JDC Blank Contract.pdf` ([link](https://jdcremodeling.sharepoint.com/sites/Documents/Shared%20Documents/JDC/Forms/Sales/JDC%20Blank%20Contract.pdf)) | modified 2026-08-19 | The only truly blank copy. Its payment schedule is the **new-house** version (foundation, under roof, drywall, cabinets). |
| JDC Blank Contract.docx | same folder ([link](https://jdcremodeling.sharepoint.com/sites/Documents/Shared%20Documents/JDC/Forms/Sales/JDC%20Blank%20Contract.docx)) | modified 2026-09-28 | Same wording, but it is **not blank any more**: someone saved one customer's job into the template (Greg Schwartz, 64 Dearborn Court, $8,471.25). Its payment schedule is the **remodel** version ($500 at signing, a payment when materials are ordered, balance at completion). Worth telling Lisa so the next contract doesn't start from a real customer's details. |
| Contract.AdamsBathrooms.docx | `JDC/Jobs/2026/Adams Bathrooms/` | 2026-08-31 | Remodel example: "Specifications are as stated in the estimate"; payment milestone "when one bathroom is complete". |
| FlooringandKitchenContract.Smallwood Kitchen.docx | `JDC/Jobs/2026/Smallwood Kitchen/` | 2026-08-17 | Remodel example: "estimate printed on 08/17/2026"; price followed by "dollars cash"; milestones "cabinets measured / flooring complete / drywall finished". |
| ConstructionContract.Evans.docx | `JDC/Jobs/2026/Evans/` | 2026-06-09 | Addition example: five milestones ("ordering materials", "project begins", "under roof", "drywall begins"). |
| Murray Contract.docx | `JDC/Jobs/2026/Murray Pool House/` | 2026-09-09 | Newest filled-in contract; new-house schedule. |

Other files found but **not** used for the homeowner contract:
- `JDC/Forms/Sales/JDC Design Contract.docx` (2026-02-02): a separate paid **Design Services** agreement ($1,200 typical, two revisions included). It is its own contract type; see section 6.
- Subcontractor agreements (`JDC/Subcontractors/Subcontractor Agreement/`), rental, loan and sewer agreements: not homeowner contracts.
- `JDC/Commerical Contracts.doc` (2009): an old contract list, not wording.

The wording is the same in every 2026 contract checked (Blank pdf/docx, Adams, Smallwood, Evans, Murray). Only the
fill-in blanks change, plus one optional word ("cash") after the price.

## 2. Full clause text (from JDC Blank Contract.pdf, 2026-08-19)

The text below is copied word for word, with blanks shown as `{{field}}`. The paper version runs as continuous
paragraphs; the numbering is added here only so each clause can be referred to. There are **12 clauses** plus the
signature block.

**Title:** Construction Contract Proposal

1. **Parties / request.** We herewith submit proposal for materials and labor to be supplied at the sole request and order of: `{{owner_names}}` hereinafter referred to as "OWNER" for work to be performed at premises set forth below, according to the following terms and specifications:
   `{{site_address_line1}}`
   `{{city}}, {{state}} {{postal_code}}`

2. **Specifications.** (Specifications are as stated in the `{{spec_reference}}`)
   *Seen in use as:* "Specifications Chart" (new houses), "estimate" (Adams), "estimate printed on `{{estimate_date}}`." (Evans, Smallwood).

3. **Materials warranty.** All materials are guaranteed to be as specified and to carry manufacturer's warranty.

4. **Workmanship standard.** All work will be completed in a neat and workmanlike manner (conforming to and remedied as per the Indiana Quality Assurance Building Standards manual).

5. **Disputes / arbitration.** In the event a dispute arises regarding satisfaction of workmanship, materials and/or other, both parties agree to bind themselves over to arbitration by a qualified arbitrator chosen by the Indiana Builders Association and will abide by the findings and resolutions.

6. **Labor warranty.** Our labor comes with a one (1) year warranty.

7. **Extras / changes.** Any alteration or deviation from above specifications involving extra labor and/or material costs will become an extra charge over the below agreed amount.

8. **Side agreements / entire agreement.** Agreements made with mechanics or subcontractors on the job are not recognized. No statement, arrangement or understanding, expressed or implied not contained herein will be recognized.

9. **Material price increases (escalation) and termination.** The parties acknowledge that the contract price is based on the prices of materials as of the date hereof. If the price of any material to be used in the work increases by more than five percent from the price used in determining the contract price, the contract price is subject to being increased to account for the increase in the price of such materials. In the event of any such increases, Contractor shall notify Owner and the parties shall seek to adjust the contract price pursuant to a written change order to be signed by both parties. If the parties are unable to mutually agree to an adjusted contract price, then either party may terminate this Contract by providing written notice to the other party, in which event this Contract shall be deemed terminated. Owner shall be liable for its nonrefundable Deposit, for any work that Contractor has performed through the date of cancellation, and for any materials ordered or subcontractors retained through the time of cancellation.

10. **Delays.** JDC Remodeling, LLC is not responsible for delays due to back ordered materials or circumstances beyond our control.

11. **Price and payment schedule.** We propose to furnish and install the above complete in accordance with the above specifications for the sum of $`{{contract_amount}}` dollars.
    Payment to be made as follows: $`{{deposit}}` upon execution of the contract, $`{{amount_2}}` when `{{milestone_2}}`, $`{{amount_3}}` when `{{milestone_3}}`, ... and balance upon substantial completion, plus any agreed upon extras. Any extras will be made through a change order.
    *The blank PDF prints the new-house milestones:* "when foundation is complete, ... when home is under roof, ... when drywall is hung, ... when cabinets are set". *Remodel contracts replace them:* "when ordering materials", "when one bathroom is complete", "when cabinets are measured", "when the flooring is complete", "when drywall is finished", "when project begins", "when under roof", "when drywall begins". The number of payments varies (2 to 6). The first payment was $500.00 in every 2026 remodel contract checked; Murray used five equal payments instead.

12. **Acceptance, ownership and late charge.** The foregoing terms, specifications and conditions are satisfactory and are hereby agreed to. You are authorized to do the work as specified and payment will be as outlined above. The owner upon signing this agreement represents and warrants that he/she is the owner of the premises, and that he/she has read this agreement and agrees also to pay, after thirty (30) days of completion, a 1-1/2% service charge per month on any unpaid balance.

**Signature block:**
```
JDC Remodeling, LLC                {{owner_names}}   (the blank says "Client")
Date: {{date}}
```
The paper form has one date line and no printed lines for the contractor's signer name or title.

## 3. Fill-in fields mapped to BuildOS data

Columns verified against the live database on 2026-12-04.

| Blank | Example values seen | BuildOS source (best first) | Notes |
|---|---|---|---|
| `owner_names` | "Patrick and Joy Adams", "Brittney Evans and Kelly Timons" | `jobs.client_name` -> `leads.client_name` -> primary `contacts.full_name` (`is_primary`) | Often two people. The online form should allow more than one signer, or one name field that holds both. |
| `site_address_line1` | "22844 Lincoln Court" | `jobs.site_address` -> `leads.address` | `leads.address` is one free-text field; `jobs` has it split up. |
| `city`, `state`, `postal_code` | "Lawrenceburg, IN 47025" | `jobs.city`, `jobs.state`, `jobs.postal_code` | `jobs.state` is messy: IN / In / Ind / IN. / OH / Oh / KY / TN / blank. Needs cleaning before the state decides which wording to use (see section 5). |
| `spec_reference` | "estimate printed on 08/17/2026" | the accepted `estimates` row: `title`, `version`, `client_approved_at` / `locked_at` | Online, the accepted estimate's lines (shown through `estimates.proposal_display`) can be attached to the contract itself instead of being referred to by print date. |
| `estimate_date` | "6-9-2026" | `estimates.locked_at` or `estimates.client_approved_at` | |
| `contract_amount` | "$37,284.21" | total of the accepted estimate (`estimate_lines` quantity x unit_cost x (1 + markup_pct/100), client-visible lines) | After signing, write this to `jobs.contract_amount` and lock it (roadmap item). |
| optional "cash" after price | "dollars cash" (Smallwood) | none | Only one contract used it. August to decide whether it is needed. |
| `deposit` | $500.00 | **no field today** | Usually $500. Needs a new field or a company default. |
| `amount_n` / `milestone_n` (payment schedule) | "$11,000 when ordering materials" | **no field today** | A list of {amount, when} rows typed by the office per job, with presets for "Remodel" and "New house". The amounts should add up to the contract amount (the balance comes last). Invoicing stays in QuickBooks; this is only the agreed schedule. |
| `date` | "June 9, 2026" | time the homeowner signs (then the countersign time) | The online version records both signatures' times. |
| Contractor signer | blank line | the staff user who countersigns (August, Lisa or Jason) | |

Not on the paper form, but already in BuildOS and possibly useful: `jobs.start_date`, `jobs.target_completion_date`,
`jobs.job_number`, `jobs.client_email`, `jobs.client_phone`, `jobs.warranty_start_date` / `warranty_end_date`
(the 1-year labor warranty could set these when the job is completed).

## 4. Change Order wording (kept separate)

**No current Change Order form was found.** Every "Change Order" document in SharePoint is from 2013-2017 and
titled "Owner Occupied Rehabilitation Change Order" (for example `JDC/JDC OLD/McCord/McCord Change Order_0002.pdf`,
2013-10-25, a scan with poor text recognition). In 2026 change orders lived in BuilderTrend, and now live in BuildOS
(`change_orders` table, approved at `/co/<token>` with a single button and no signature).

Old JDC change order wording (scan cleaned up, from McCord Change Order #4, 2013):

> Change Order Number: `{{co_number}}`  Date: `{{date}}`
> This Change Order is a change to the original contract dated: `{{contract_date}}`
> Homeowner: `{{owner_names}}`  Contractor: JDC Construction
> This Change Order shall add `{{days}}` days to the completion date.
> This Change Order is made in order to modify, change, or clarify the work under the above noted Contract and the Order is made a part of this Contract. This Change Order shall supersede any previous drawings, Change Orders, Specifications or Agreements made regarding the work contained herein. The Contractor is hereby requested to comply with this document.
> Desc / Amount: (lines, each with a description and a + or - amount)
> Totals: Original Contract Amount / Previous Change Orders Total / Current Change Order Total / Total Adjusted Contract
> Contractor is authorized to proceed with the work specified in this order.
> Homeowner ________ Date ________

It maps well to BuildOS: `change_orders.co_number`, `title`/`description`, `amount`, `job_id` -> `jobs.contract_amount`
(original), the sum of earlier approved change orders (previous total), and the signed contract date. "Days added" has
no field today. The contract itself also commits to change orders: clauses 7, 9 and 11 say extras and material price
increases go through "a written change order to be signed by both parties". That fits roadmap item 4 (Change Orders
signed like the Contract).

BuilderTrend's only stored approval text (BT backup `bt-export/templates/sales/*.json`, used for estimates, lead
proposals and change orders) was: *"I confirm that my action here represents my electronic signature and is binding."*
That is a possible starting point for the e-sign consent line; the lawyer should check it.

## 5. For the lawyer (questions to check; not advice)

These are things a non-lawyer noticed while copying the wording. Each needs August's lawyer, not a code decision.

1. **Company name.** The contract says "JDC Remodeling, LLC" everywhere. The old change orders say "JDC Construction", and the company is also referred to as JDC Construction LLC. Which legal name goes on the contract?
2. **Indiana home improvement contract rules.** Indiana has a Home Improvement Contracts law (IC 24-5-11) that lists what a home improvement contract must contain. The current form has **no start date, no completion date, no contractor address or phone, and no printed signer name**. Does the form need any of these?
3. **Right to cancel / 3-day notice.** The form has no cancellation notice. If a contract is signed at the customer's home, or now online from home, do federal (FTC "cooling-off" rule) or Indiana home-solicitation rules require a cancellation notice and form? Does clause 9's "nonrefundable Deposit" fit with that?
4. **Other states.** The form is written for Indiana (Indiana Quality Assurance Building Standards manual, Indiana Builders Association arbitration). BuildOS has **12 Ohio jobs, 3 Kentucky and 1 Tennessee** (by `jobs.state`). Does an Ohio or Kentucky job need different wording or notices (for example Ohio's home solicitation sales rules)?
5. **Arbitration clause.** Is a binding-arbitration clause by an arbitrator "chosen by the Indiana Builders Association" still right, and is it enforceable as written for consumers? Does the Indiana Quality Assurance Building Standards manual still exist under that name?
6. **1.5% per month service charge** on balances unpaid 30 days after completion: OK for consumer contracts, and does it need more disclosure?
7. **Material price increase clause** (5% trigger, either party may terminate): any notice-timing or consumer-protection issues?
8. **Electronic signing.** The plan is: tick an e-sign consent box, type a name, draw a signature, no login; JDC countersigns; both get a signed PDF by email. Is that enough under Indiana's electronic-signature law (Uniform Electronic Transactions Act) and the federal E-SIGN Act for a consumer, and what consent and record-keeping wording is needed? Is the BuilderTrend disclaimer sentence above good enough?
9. **Two owners.** Many contracts name two owners (spouses). Must both sign online?
10. **Design Contract.** If online signing will also cover the separate Design Services agreement, the lawyer should read that one too.

## 6. How a Customer Page could grow out of today's Proposal Page

What exists today:
- **Proposal Pages** (`proposal_pages` table, `scripts/proposal-page.ts`, served at `/p/<token>` by `src/app/p/[token]/route.ts`): one hand-built HTML page per lead, written by Claude from August's brief, the lead and (optionally) the estimate (`price_mode = 'estimate'`). The page opens without a login once published (team members can preview drafts), counts views, and adds a comment layer so customers can leave pinned comments and uploads (`/api/public/proposal-pages/[token]/comments`). It belongs to a **lead**, not a job.
- **Estimate client link** (`/proposals/<estimate.public_token>`): the itemized estimate shown according to `estimates.proposal_display` (BuilderTrend-style column, phase and total-only settings, plus optional `showTerms` / `showSignature` with `termsText`). Accepting it stores a typed `client_name` and `client_signature` (typed text only), sets `client_approved_at`, and **automatically converts the lead into a Job**.
- **Change order link** (`/co/<change_orders.client_token>`): one Approve/Reject button, no signature.

A natural path, in line with ADR 0001 (one private link per Job, no login):
1. **One Customer Page per Job**: a `customer_pages`-style record tied to `jobs.id` with its own long random token, plus "turn off link / issue new link" (the ADR requires this). When a lead's estimate is accepted and becomes a Job, the lead's Proposal Page and comment history can carry over or be linked, so the customer keeps one place.
2. **Fixed layout instead of hand-written HTML**: the Proposal Page is custom HTML for selling; the Customer Page should be a fixed BuildOS layout with sections (Proposal/Estimate, Contract, Change Orders, Photos, Selections), so new parts appear without anyone writing HTML. The hand-built sales page can still be shown inside it.
3. **Contract section**: built from the section-2 wording plus the accepted estimate (shown through `proposal_display`) and the section-3 fields. The signing flow upgrades what `/proposals/<token>` does today (typed name only) to: e-sign consent tick box, typed name, drawn signature, time, IP address and device; then countersigning by August, Lisa or Jason; a signed PDF emailed to both sides and saved to the Job's documents/SharePoint folder; and `jobs.contract_amount` locked. The existing print page (`src/app/(standalone)/leads/[id]/proposals/[estimateId]/print`) is a starting point for the PDF.
4. **Change Orders next** (roadmap item 4): move `/co/<token>` into the Customer Page and use the same signature flow, using the section-4 wording and running totals (original contract, previous change orders, this change order, adjusted contract).
5. **Reuse what is there**: the comment layer, the view counting, the "team can preview unpublished" rule and `proposal_display` all carry straight over.
