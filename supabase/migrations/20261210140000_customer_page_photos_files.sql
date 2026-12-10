-- Customer Page: photos and files as items (spec #9, issue #18).
-- The office picks a photo (from the Job's Daily Logs, or uploaded) or a file from the Job's
-- folder (floor plans, PDFs, spec sheets). A folder file is copied into the private
-- customer-page-media bucket when picked; the Client only ever gets it through the page's link,
-- and only while its item is shown. Backward compatible: existing rows are untouched and code
-- that doesn't know the new kinds never writes them.

create table if not exists public.customer_page_media (
  id uuid primary key default gen_random_uuid(),
  customer_page_id uuid not null references public.customer_pages(id) on delete cascade,
  kind text not null check (kind in ('photo', 'file')),
  source text not null check (source in ('upload', 'log_photo', 'job_folder')),
  storage_path text,
  log_photo_id uuid references public.log_photos(id) on delete cascade,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  -- The SharePoint item it was copied from, so the same file isn't added twice.
  source_item_id text,
  caption text,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (
    (source = 'log_photo' and log_photo_id is not null and kind = 'photo') or
    (source in ('upload', 'job_folder') and storage_path is not null)
  )
);

create index if not exists customer_page_media_page_idx on public.customer_page_media (customer_page_id);

alter table public.customer_page_media enable row level security;

alter table public.customer_page_items
  add column if not exists media_id uuid references public.customer_page_media(id) on delete cascade;

alter table public.customer_page_items drop constraint if exists customer_page_items_kind_check;
alter table public.customer_page_items add constraint customer_page_items_kind_check
  check (kind in ('proposal', 'contract', 'update', 'change_order', 'estimate', 'photo', 'file'));

alter table public.customer_page_items drop constraint if exists customer_page_items_check;
alter table public.customer_page_items add constraint customer_page_items_check check (
  (kind = 'proposal'     and proposal_page_id is not null and contract_id is null and update_id is null and change_order_id is null and estimate_id is null and media_id is null) or
  (kind = 'contract'     and contract_id is not null and proposal_page_id is null and update_id is null and change_order_id is null and estimate_id is null and media_id is null) or
  (kind = 'update'       and update_id is not null and proposal_page_id is null and contract_id is null and change_order_id is null and estimate_id is null and media_id is null) or
  (kind = 'change_order' and change_order_id is not null and proposal_page_id is null and contract_id is null and update_id is null and estimate_id is null and media_id is null) or
  (kind = 'estimate'     and estimate_id is not null and proposal_page_id is null and contract_id is null and update_id is null and change_order_id is null and media_id is null) or
  (kind in ('photo', 'file') and media_id is not null and proposal_page_id is null and contract_id is null and update_id is null and change_order_id is null and estimate_id is null)
);

create unique index if not exists customer_page_items_media_uniq
  on public.customer_page_items (media_id) where media_id is not null;
