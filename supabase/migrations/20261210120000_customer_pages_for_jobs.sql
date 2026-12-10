-- Every Job gets a Customer Page (issue #12). A Job made from a Lead keeps the Lead's page;
-- a Job created without a Lead gets its own: a customer_pages row with job_id set and no lead_id.
-- Backward compatible: existing Lead pages, tokens and links are untouched, and code that
-- looks pages up by lead_id keeps working (lead_id stays unique among Lead pages).

alter table public.customer_pages alter column lead_id drop not null;

-- One Job-only page per Job.
create unique index if not exists customer_pages_job_only_uniq
  on public.customer_pages (job_id) where lead_id is null;

-- Look-ups by Job (the Job's page, the signed-contract email link).
create index if not exists customer_pages_job_idx on public.customer_pages (job_id);
