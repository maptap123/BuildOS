-- Customers can attach photos to a proposal-page comment ("I want the vanity to look like this").
-- Files live in the public proposal-assets bucket under comments/<page_id>/; this column holds the paths.
alter table public.proposal_page_comments
  add column if not exists attachments text[] not null default '{}';
