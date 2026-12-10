-- Customer Page: an Estimate can go on the page by itself (spec #9, ticket #13).
-- The Client always sees it without line or Phase prices, only one total; that rule lives in
-- src/lib/customerPages/view.ts, not here. Backward compatible: existing rows are untouched and
-- code that doesn't know the new kind never writes it.

alter table public.customer_page_items
  add column if not exists estimate_id uuid references public.estimates(id) on delete cascade;

alter table public.customer_page_items drop constraint if exists customer_page_items_kind_check;
alter table public.customer_page_items add constraint customer_page_items_kind_check
  check (kind in ('proposal', 'contract', 'update', 'change_order', 'estimate'));

alter table public.customer_page_items drop constraint if exists customer_page_items_check;
alter table public.customer_page_items add constraint customer_page_items_check check (
  (kind = 'proposal'     and proposal_page_id is not null and contract_id is null and update_id is null and change_order_id is null and estimate_id is null) or
  (kind = 'contract'     and contract_id is not null and proposal_page_id is null and update_id is null and change_order_id is null and estimate_id is null) or
  (kind = 'update'       and update_id is not null and proposal_page_id is null and contract_id is null and change_order_id is null and estimate_id is null) or
  (kind = 'change_order' and change_order_id is not null and proposal_page_id is null and contract_id is null and update_id is null and estimate_id is null) or
  (kind = 'estimate'     and estimate_id is not null and proposal_page_id is null and contract_id is null and update_id is null and change_order_id is null)
);

create unique index if not exists customer_page_items_estimate_uniq
  on public.customer_page_items (customer_page_id, estimate_id) where estimate_id is not null;
