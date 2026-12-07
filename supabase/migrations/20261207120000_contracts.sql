-- Contracts: JDC's standard homeowner contract, signed online on the Customer Page.
-- One Contract per Estimate. The office edits it (names, address, Payment Schedule)
-- until the Homeowner signs; signing accepts the Estimate, and from then on the row
-- and the Job's contract amount are locked. JDC's side is pre-signed by Lisa Cox.

create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null unique references public.estimates(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'signed')),
  owner_names text not null default '',
  site_address text not null default '',
  site_city_line text not null default '',      -- "Lawrenceburg, IN 47025"
  contract_amount numeric(12,2),                 -- snapshot taken at signing
  payments jsonb not null default '[]'::jsonb,   -- [{ amount: number, when: text }]; last = balance
  jdc_signer_name text not null default 'Lisa Cox',
  -- Filled in at signing; never changed afterwards.
  signers jsonb,                                 -- [{ name, signature_png, signed_at }]
  consent_text text,
  signed_at timestamptz,
  signed_ip text,
  signed_user_agent text,
  wording_snapshot jsonb,                        -- clauses + estimate lines exactly as signed
  pdf_path text,                                 -- documents bucket
  document_id uuid references public.documents(id) on delete set null,
  emailed_at timestamptz,
  email_error text,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contracts_job_idx on public.contracts(job_id);
create index if not exists contracts_lead_idx on public.contracts(lead_id);

alter table public.contracts enable row level security;
-- All access goes through server routes with the service role.

-- A signed Contract can't be edited, except to record where its PDF/email went.
create or replace function public.contracts_lock_signed() returns trigger
language plpgsql as $$
begin
  if old.status = 'signed' then
    if new.status is distinct from old.status
       or new.owner_names is distinct from old.owner_names
       or new.site_address is distinct from old.site_address
       or new.site_city_line is distinct from old.site_city_line
       or new.contract_amount is distinct from old.contract_amount
       or new.payments is distinct from old.payments
       or new.signers is distinct from old.signers
       or new.signed_at is distinct from old.signed_at
       or new.wording_snapshot is distinct from old.wording_snapshot
       or new.estimate_id is distinct from old.estimate_id then
      raise exception 'This contract is signed and can no longer be changed. Use a change order.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists contracts_lock_signed on public.contracts;
create trigger contracts_lock_signed before update on public.contracts
for each row execute function public.contracts_lock_signed();

-- Once a Job has a signed Contract, its contract amount is locked to that Contract.
create or replace function public.jobs_lock_contract_amount() returns trigger
language plpgsql as $$
declare
  signed_amount numeric;
begin
  if new.contract_amount is distinct from old.contract_amount then
    select c.contract_amount into signed_amount
    from public.contracts c
    where c.job_id = new.id and c.status = 'signed'
    order by c.signed_at desc
    limit 1;
    if found and new.contract_amount is distinct from signed_amount then
      raise exception 'The contract amount is locked by the signed contract. Use a change order.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists jobs_lock_contract_amount on public.jobs;
create trigger jobs_lock_contract_amount before update of contract_amount on public.jobs
for each row execute function public.jobs_lock_contract_amount();
