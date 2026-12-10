---
status: accepted
---

# Proposals are built from pieces on the Customer Page, not written as one-off pages

Until December 2026 each Proposal was a one-of-a-kind HTML page that Claude wrote from the office's brief (`proposal_pages.html`, `scripts/proposal-page.ts`). From now on the office builds a Proposal inside the Customer Page builder from a fixed set of pieces (intro text, photo/render gallery, video, floor plans, the Estimate, an included / not-included list, notes), and Fixer can draft one from photos, plans, an Estimate and a few sentences. Decided by August, 2026-12-10.

We chose pieces over custom pages because the office has to be able to make and change Proposals without a developer in the loop, every Proposal has to look like it belongs on the redesigned Customer Page, and Fixer can fill in pieces but should not be writing free-form HTML that reaches Clients. The cost is that Proposals lose some of their one-off character.

## Consequences

- The Proposals already written the old way (Rosie Swanson-Hall's Option 1 and Option 2, JDC's first) stay exactly as they are and keep working. Nothing new is made that way.
- The comment layer for old Proposals keeps working for those pages; whether customers can comment on new Proposals is decided with the builder.
- The Estimate inside a Proposal is always shown the Client way: no line prices, one total.
