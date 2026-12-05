-- Job trash (2026-12-04).
--
-- Deleting a Job now moves it to the trash: jobs.deleted_at is set and nothing
-- else changes (its logs, time, tasks, schedule, budget and the Lead's job link
-- all stay). It can be restored for 30 days. After that the purge cron
-- (/api/cron/job-trash-purge) deletes it for good through the existing hard
-- delete, which takes its child records with it and empties the Lead's link.
--
-- Hiding: every logged-in (RLS) read of jobs now skips trashed jobs. Service-role
-- reads bypass RLS, so the app also filters them out in code
-- (src/lib/jobs/trash.ts). The Fixer employee read tool (service role, dynamic
-- SQL) gets the same filter for list_jobs.

alter table public.jobs
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.users(id) on delete set null;

create index if not exists jobs_deleted_at_idx
  on public.jobs (deleted_at)
  where deleted_at is not null;

-- Logged-in reads never see trashed jobs. The Trash screen reads through the
-- server (service role) after checking jobs.can_delete.
drop policy if exists jobs_select on public.jobs;
create policy jobs_select on public.jobs
  for select
  using (
    deleted_at is null
    and exists (
      select 1 from user_permissions
      where user_permissions.user_id = auth.uid()
        and user_permissions.module = 'jobs'
        and user_permissions.can_view = true
    )
  );

-- Fixer employee list_jobs: skip trashed jobs. Patched in place (the function is
-- long and security-sensitive); fails loudly if its text no longer matches.
do $$
declare
  def text;
  patched text;
  needle text := 'where ($2::uuid is null or t.%I=$2) and';
begin
  select pg_get_functiondef(p.oid) into def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'read_fixer_employee_tool';

  if def is null then
    raise notice 'read_fixer_employee_tool not found; skipped';
    return;
  end if;
  if position('t.deleted_at is null' in def) > 0 then
    return; -- already patched
  end if;
  if position(needle in def) = 0 then
    raise exception 'read_fixer_employee_tool changed; patch the trash filter by hand';
  end if;

  patched := replace(
    def,
    needle,
    'where ($2::uuid is null or t.%I=$2) and %s and'
  );
  -- The new %s placeholder takes the trash filter; supply it right after the id column argument.
  patched := replace(
    patched,
    $r$case when m in ('jobs','admin') then 'id' else 'job_id' end,$r$,
    $r$case when m in ('jobs','admin') then 'id' else 'job_id' end,case when m='jobs' then 't.deleted_at is null' else 'true' end,$r$
  );
  if position($r$case when m='jobs' then 't.deleted_at is null' else 'true' end$r$ in patched) = 0 then
    raise exception 'read_fixer_employee_tool format arguments changed; patch by hand';
  end if;
  execute patched;
end $$;
