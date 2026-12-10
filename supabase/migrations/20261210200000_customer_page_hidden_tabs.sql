-- The office can turn a Client's Customer Page tab off by hand (Proposal, Estimate, Documents,
-- Updates). A turned-off tab and everything on it is out of the Client's sight; Home always stays.
alter table public.customer_pages
  add column if not exists hidden_tabs text[] not null default '{}';

alter table public.customer_pages
  drop constraint if exists customer_pages_hidden_tabs_known;
alter table public.customer_pages
  add constraint customer_pages_hidden_tabs_known
  check (hidden_tabs <@ array['proposal', 'estimate', 'documents', 'updates']::text[]);
