-- Lead and Job stay intertwined (CLEANUP.md "To build" #1, 2026-12-04).
--
-- Estimates and Proposal Pages are stored once, against the Lead. The Job shows
-- the very same rows through jobs.lead_id, so an edit or delete shows in both
-- places. What this migration adds:
--   1. A Lead that has a Job can no longer be deleted (it used to cascade away
--      every estimate and proposal page, leaving the Job with its link emptied).
--   2. A Job can be deleted deliberately from the Job itself: the Lead keeps its
--      estimates and proposal pages and simply loses its job link (before, the
--      leads.converted_job_id FK silently blocked deleting any converted job).
--   3. estimates.job_id is kept filled in for every estimate whose Lead has a
--      Job, so anything that looks estimates up by job finds them.
-- Nothing is deleted: only FK delete rules change, triggers are added, and empty
-- estimates.job_id values are filled in.

-- 1. Block deleting a Lead that has a Job ---------------------------------------
create or replace function public.guard_lead_with_job_deletion()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from jobs j
    where j.lead_id = old.id
       or (j.id = old.converted_job_id and j.lead_id is null)
  ) then
    raise exception using errcode = '23503',
      message = 'This lead has a job, so it cannot be deleted. Its estimates and proposals are shared with the job. Delete the job first (from the job itself) if you really mean to.',
      constraint = 'leads_delete_blocked_by_job';
  end if;
  return old;
end;
$$;

drop trigger if exists leads_block_delete_with_job on public.leads;
create trigger leads_block_delete_with_job
  before delete on public.leads
  for each row execute function public.guard_lead_with_job_deletion();

-- Belt and braces: the job's own link can no longer be emptied by a lead delete.
alter table public.jobs drop constraint if exists jobs_lead_id_fkey;
alter table public.jobs
  add constraint jobs_lead_id_fkey foreign key (lead_id)
  references public.leads(id) on delete restrict;

-- 2. Deleting a Job (deliberately, from the Job) unlinks its Lead -------------
alter table public.leads drop constraint if exists leads_converted_job_id_fkey;
alter table public.leads
  add constraint leads_converted_job_id_fkey foreign key (converted_job_id)
  references public.jobs(id) on delete set null;

-- 3. Keep estimates.job_id in step with the Lead's Job -------------------------
create or replace function public.estimates_fill_job_id()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.job_id is null and new.lead_id is not null then
    select j.id into new.job_id from jobs j where j.lead_id = new.lead_id limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists estimates_fill_job_id on public.estimates;
create trigger estimates_fill_job_id
  before insert or update of lead_id on public.estimates
  for each row execute function public.estimates_fill_job_id();

create or replace function public.jobs_link_lead_estimates()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.lead_id is not null then
    update estimates set job_id = new.id
    where lead_id = new.lead_id and job_id is null;
  end if;
  return null;
end;
$$;

drop trigger if exists jobs_link_lead_estimates on public.jobs;
create trigger jobs_link_lead_estimates
  after insert or update of lead_id on public.jobs
  for each row execute function public.jobs_link_lead_estimates();

-- Backfill: only fills empty values, never overwrites one.
update public.estimates e
set job_id = j.id
from public.jobs j
where j.lead_id = e.lead_id
  and e.job_id is null;
