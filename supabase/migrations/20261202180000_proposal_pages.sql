-- Proposal pages: one-of-a-kind customer-facing pages hung off a lead. August gives the
-- brief + media; Claude writes the HTML (stored here); customers view it by token and
-- drop pinned comments on it. All access is through server routes (service role).

create table if not exists public.proposal_pages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  name text not null,
  brief text,
  price_mode text not null default 'none' check (price_mode in ('none','ballpark','estimate')),
  price_note text,                       -- the ballpark range, or notes on how to show the estimate
  estimate_id uuid references public.estimates(id) on delete set null,
  html text,                             -- written by Claude; null until built
  status text not null default 'brief' check (status in ('brief','built','published')),
  public_token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  view_count integer not null default 0,
  last_viewed_at timestamptz,
  sort_order integer not null default 0,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists proposal_pages_lead_idx on public.proposal_pages(lead_id);

create table if not exists public.proposal_page_assets (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.proposal_pages(id) on delete cascade,
  storage_path text not null,            -- in the public `proposal-assets` bucket
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists proposal_page_assets_page_idx on public.proposal_page_assets(page_id);

create table if not exists public.proposal_page_comments (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.proposal_pages(id) on delete cascade,
  parent_id uuid references public.proposal_page_comments(id) on delete cascade,
  author_name text not null,
  is_staff boolean not null default false,
  body text not null,
  anchor_path text,                      -- child-index path from <body> to the clicked element
  anchor_x real,                         -- click position inside that element, 0..1
  anchor_y real,
  page_x real,                           -- fallback: fraction of document width
  page_y integer,                        -- fallback: px from top of document
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists proposal_page_comments_page_idx on public.proposal_page_comments(page_id, created_at);

alter table public.proposal_pages enable row level security;
alter table public.proposal_page_assets enable row level security;
alter table public.proposal_page_comments enable row level security;

-- Media must render for customers who aren't logged in; paths contain a random uuid.
insert into storage.buckets (id, name, public)
values ('proposal-assets', 'proposal-assets', true)
on conflict (id) do nothing;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array[
  'proposal_accepted','proposal_declined','co_signed','co_rejected','lead_created','task_assigned',
  'task_blocked','log_missing','schedule_confirmed','schedule_declined','schedule_question',
  'qb_change_pending','proposal_page_comment'
]));
