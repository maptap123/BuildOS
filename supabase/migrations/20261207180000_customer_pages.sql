-- Customer Page: one private link per Lead (and the Job it becomes), see
-- docs/specs/customer-page.md. Everything is read and written through the service-role
-- client in API routes, so RLS is on with no policies (no direct client access).

create table if not exists public.customer_pages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null unique references public.leads(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  public_token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  link_enabled boolean not null default true,
  -- The Proposal option the Homeowner chose (marked by the office).
  chosen_proposal_page_id uuid references public.proposal_pages(id) on delete set null,
  view_count integer not null default 0,
  last_viewed_at timestamptz,
  created_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_page_updates (
  id uuid primary key default gen_random_uuid(),
  customer_page_id uuid not null references public.customer_pages(id) on delete cascade,
  body text not null default '',
  posted_by uuid references public.users(id),
  posted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A photo on an Update: either uploaded (private bucket customer-page-media) or one
-- Daily Log photo picked by the office. Only these photos ever reach the Homeowner.
create table if not exists public.customer_page_update_photos (
  id uuid primary key default gen_random_uuid(),
  update_id uuid not null references public.customer_page_updates(id) on delete cascade,
  source text not null check (source in ('upload', 'log_photo')),
  storage_path text,
  log_photo_id uuid references public.log_photos(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check ((source = 'upload' and storage_path is not null) or (source = 'log_photo' and log_photo_id is not null))
);

-- What is on the page. Removing an item deletes this row only, never the record behind it.
create table if not exists public.customer_page_items (
  id uuid primary key default gen_random_uuid(),
  customer_page_id uuid not null references public.customer_pages(id) on delete cascade,
  kind text not null check (kind in ('proposal', 'contract', 'update')),
  proposal_page_id uuid references public.proposal_pages(id) on delete cascade,
  contract_id uuid references public.contracts(id) on delete cascade,
  update_id uuid references public.customer_page_updates(id) on delete cascade,
  shown boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'proposal' and proposal_page_id is not null and contract_id is null and update_id is null) or
    (kind = 'contract' and contract_id is not null and proposal_page_id is null and update_id is null) or
    (kind = 'update'   and update_id is not null and proposal_page_id is null and contract_id is null)
  )
);
create unique index if not exists customer_page_items_proposal_uniq on public.customer_page_items (customer_page_id, proposal_page_id) where proposal_page_id is not null;
create unique index if not exists customer_page_items_contract_uniq on public.customer_page_items (customer_page_id, contract_id) where contract_id is not null;
create unique index if not exists customer_page_items_update_uniq on public.customer_page_items (update_id) where update_id is not null;

-- Every "Email the customer?" send (or failed send), for the record.
create table if not exists public.customer_page_emails (
  id uuid primary key default gen_random_uuid(),
  customer_page_id uuid not null references public.customer_pages(id) on delete cascade,
  to_address text not null,
  subject text not null,
  body text not null,
  status text not null check (status in ('sent', 'failed')),
  error text,
  sent_by uuid references public.users(id),
  sent_at timestamptz not null default now()
);

create index if not exists customer_page_updates_page_idx on public.customer_page_updates (customer_page_id);
create index if not exists customer_page_items_page_idx on public.customer_page_items (customer_page_id);
create index if not exists customer_page_emails_page_idx on public.customer_page_emails (customer_page_id);

alter table public.customer_pages enable row level security;
alter table public.customer_page_updates enable row level security;
alter table public.customer_page_update_photos enable row level security;
alter table public.customer_page_items enable row level security;
alter table public.customer_page_emails enable row level security;

insert into storage.buckets (id, name, public)
values ('customer-page-media', 'customer-page-media', false)
on conflict (id) do nothing;
