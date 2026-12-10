-- Proposals built from pieces (issue #19, docs/adr/0003-proposals-built-from-pieces.md).
-- A Proposal is still a proposal_pages row (so "mark chosen", the Customer Page item and the
-- Contract's Estimate work as before). `pieces` holds what the office built in the Customer
-- Page builder, in the order the Client reads it:
--   [{ "id": "...", "type": "intro",       "title": "...", "text": "..." },
--    { "id": "...", "type": "gallery",     "title": "...", "asset_ids": ["<proposal_page_assets.id>", ...] },
--    { "id": "...", "type": "video",       "title": "...", "asset_id": "<proposal_page_assets.id>" },
--    { "id": "...", "type": "floor_plans", "title": "...", "asset_ids": [...] },
--    { "id": "...", "type": "estimate",    "estimate_id": "<estimates.id>" },     -- at most one
--    { "id": "...", "type": "included",    "included": ["..."], "not_included": ["..."] },
--    { "id": "...", "type": "notes",       "title": "...", "text": "..." }]
-- Null means an old-style Proposal written as its own HTML page (Rosie's); those keep working
-- unchanged and no new ones are made. The Estimate piece's estimate_id is mirrored into
-- proposal_pages.estimate_id by the app. Validation lives in src/lib/customerPages/proposalPieces.ts.
-- Backward compatible: code that doesn't know the column ignores it.

alter table public.proposal_pages add column if not exists pieces jsonb;

alter table public.proposal_pages drop constraint if exists proposal_pages_pieces_is_list;
alter table public.proposal_pages add constraint proposal_pages_pieces_is_list
  check (pieces is null or jsonb_typeof(pieces) = 'array');

comment on column public.proposal_pages.pieces is
  'Proposal built from pieces in the Customer Page builder (issue #19); null = old-style HTML page.';
