-- Draft with Fixer (issue #21, spec #9). The office drops photos/renders/plans onto a new hidden
-- Proposal, picks an Estimate and writes a few sentences; the existing background queue
-- (fixer_requests + workers/fixer/worker.py) runs Fixer, which saves the draft's pieces through
-- the draft_proposal tool. A draft request is bound to its Proposal and to the picked Estimate,
-- which it only references: it may never write Estimate lines. That is enforced below in the
-- database as well as in /api/agent (src/lib/fixer/requestScope.ts).
-- Backward compatible: existing rows and callers are kind 'estimate' and behave as before.

alter table public.fixer_requests add column if not exists kind text not null default 'estimate';
alter table public.fixer_requests add column if not exists proposal_page_id uuid references public.proposal_pages(id) on delete cascade;
alter table public.fixer_requests drop constraint if exists fixer_requests_kind_check;
alter table public.fixer_requests add constraint fixer_requests_kind_check check (
  (kind = 'estimate' and proposal_page_id is null) or (kind = 'proposal_draft' and proposal_page_id is not null)
);

-- One active Estimate Builder turn per Estimate (as before), and one active draft per Proposal.
-- A draft doesn't block the Estimate Builder's Fixer on the same Estimate.
drop index if exists public.fixer_one_active_per_estimate;
create unique index fixer_one_active_per_estimate on public.fixer_requests(estimate_id)
  where status in ('queued','running') and kind = 'estimate';
create unique index if not exists fixer_one_active_per_draft on public.fixer_requests(proposal_page_id)
  where status in ('queued','running') and kind = 'proposal_draft';

-- Queue a draft. Unlike Estimate Builder turns, the Estimate may be locked (sent, accepted):
-- the draft only shows it, never changes it.
create or replace function public.enqueue_fixer_draft(p_id uuid, p_user uuid, p_estimate uuid, p_page uuid, p_message text)
returns jsonb language plpgsql set search_path = public as $$
declare r fixer_requests;
begin
  perform expire_fixer_requests();
  perform 1 from estimates where id = p_estimate;
  if not found then raise exception 'Estimate unavailable'; end if;
  perform 1 from proposal_pages where id = p_page and pieces is not null and html is null;
  if not found then raise exception 'Draft Proposal unavailable'; end if;
  select * into r from fixer_requests where id = p_id;
  if found then
    if r.user_id <> p_user or r.estimate_id <> p_estimate or r.proposal_page_id is distinct from p_page or r.message <> p_message then
      raise exception 'Id already used';
    end if;
  else
    insert into fixer_requests(id, user_id, estimate_id, message, kind, proposal_page_id)
      values (p_id, p_user, p_estimate, p_message, 'proposal_draft', p_page) returning * into r;
  end if;
  return to_jsonb(r) - 'lease_token' - 'lease_until';
end $$;

revoke all on function public.enqueue_fixer_draft(uuid, uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.enqueue_fixer_draft(uuid, uuid, uuid, uuid, text) to service_role;

-- A draft request never proposes, adds, edits or deletes Estimate lines. stage_fixer_lines inserts
-- into estimate_line_proposals, and change_fixer_estimate_line logs into fixer_line_changes in the
-- same transaction as its edit, so refusing those inserts rolls the whole write back.
create or replace function public.fixer_refuse_draft_line_writes() returns trigger
language plpgsql set search_path = public as $$
declare rid uuid;
begin
  -- The two tables name the request column differently.
  rid := coalesce(to_jsonb(new)->>'fixer_request_id', to_jsonb(new)->>'request_id')::uuid;
  if rid is not null and exists (select 1 from fixer_requests where id = rid and kind = 'proposal_draft') then
    raise exception 'A Proposal draft never changes the Estimate or its lines';
  end if;
  return new;
end $$;

drop trigger if exists fixer_refuse_draft_line_writes on public.estimate_line_proposals;
create trigger fixer_refuse_draft_line_writes before insert or update on public.estimate_line_proposals
  for each row execute function public.fixer_refuse_draft_line_writes();
drop trigger if exists fixer_refuse_draft_line_writes on public.fixer_line_changes;
create trigger fixer_refuse_draft_line_writes before insert on public.fixer_line_changes
  for each row execute function public.fixer_refuse_draft_line_writes();

comment on column public.fixer_requests.kind is
  'estimate = Estimate Builder Fixer turn; proposal_draft = Draft with Fixer (issue #21), bound to proposal_page_id, never writes Estimate lines.';
