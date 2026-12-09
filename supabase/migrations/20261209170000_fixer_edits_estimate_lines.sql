-- Fixer edits existing estimate lines when the user explicitly tells it to (August, 2026-12-09).
--
-- Only from the estimate builder's Fixer panel (a leased fixer_requests row), only on that
-- request's own estimate, only quantity / markup_pct / notes / allowance, or a delete. Names,
-- prices and cost splits are never changed here. The instruction Fixer quotes must appear
-- word for word in the user's message, so the rule "only when explicitly asked" is enforced
-- by the database rather than by Fixer's prompt. Every change is logged in fixer_line_changes.

create table if not exists public.fixer_line_changes (
  operation_id      uuid primary key,
  request_id        uuid not null references public.fixer_requests(id) on delete cascade,
  estimate_id       uuid not null references public.estimates(id) on delete cascade,
  line_id           uuid not null,
  operation         text not null check (operation in ('edit', 'delete')),
  before            jsonb not null,
  after             jsonb,
  instruction_quote text not null,
  created_at        timestamptz not null default now()
);
create index if not exists fixer_line_changes_estimate_idx on public.fixer_line_changes (estimate_id, created_at desc);
alter table public.fixer_line_changes enable row level security;
revoke all on public.fixer_line_changes from anon, authenticated;

-- A line's revision: changes whenever anything on the line changes.
create or replace function public.fixer_line_revision(l public.estimate_lines)
returns text language sql immutable set search_path to 'public' as $$
  select md5(to_jsonb(l)::text)
$$;

-- The leased request, or an exception. Shared by both functions below.
create or replace function public.fixer_valid_request(p_request uuid, p_lease uuid)
returns public.fixer_requests language plpgsql set search_path to 'public' as $$
declare r fixer_requests;
begin
  select * into r from fixer_requests where id = p_request for update;
  if not found or r.status <> 'running' or r.lease_token is distinct from p_lease
     or r.lease_until < now() or r.deadline < now() then
    raise exception 'Request lease no longer valid';
  end if;
  return r;
end $$;

create or replace function public.read_fixer_estimate_lines(p_request uuid, p_lease uuid)
returns jsonb language plpgsql set search_path to 'public' as $$
declare r fixer_requests;
begin
  r := fixer_valid_request(p_request, p_lease);
  return jsonb_build_object(
    'estimate_id', r.estimate_id,
    'locked', coalesce((select is_locked from estimates where id = r.estimate_id), false),
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'revision', fixer_line_revision(l),
        'description', l.description, 'phase', l.phase, 'cost_code', l.cost_code, 'uom', l.uom,
        'quantity', l.quantity, 'unit_cost', l.unit_cost, 'labor_cost', l.labor_cost,
        'material_cost', l.material_cost, 'sub_cost', l.sub_cost, 'markup_pct', l.markup_pct,
        'notes', l.notes, 'allowance', l.allowance, 'client_visible', l.client_visible,
        'source', l.source, 'comp_label', l.comp_label
      ) order by l.sort_order, l.created_at)
      from estimate_lines l where l.estimate_id = r.estimate_id), '[]'::jsonb)
  );
end $$;

create or replace function public.change_fixer_estimate_line(
  p_request uuid, p_lease uuid, p_operation_id uuid, p_operation text, p_line uuid,
  p_revision text, p_patch jsonb, p_instruction_quote text, p_explicit boolean
) returns jsonb language plpgsql set search_path to 'public' as $$
declare
  r fixer_requests;
  l estimate_lines;
  done fixer_line_changes;
  k text;
  q numeric; m numeric;
  prior jsonb;
begin
  r := fixer_valid_request(p_request, p_lease);

  -- The same call retried returns what it did the first time.
  select * into done from fixer_line_changes where operation_id = p_operation_id;
  if found then
    if done.request_id <> p_request then raise exception 'Operation ID belongs to another request'; end if;
    return jsonb_build_object('applied', true, 'repeat', true, 'operation', done.operation, 'line_id', done.line_id, 'after', done.after);
  end if;

  if p_explicit is not true then raise exception 'Only on an explicit instruction'; end if;
  if p_operation not in ('edit', 'delete') then raise exception 'operation must be edit or delete'; end if;
  if length(trim(coalesce(p_instruction_quote, ''))) < 8
     or position(lower(trim(p_instruction_quote)) in lower(r.message)) = 0 then
    raise exception 'The quoted instruction is not in the user''s message';
  end if;

  perform 1 from estimates where id = r.estimate_id and not coalesce(is_locked, false) for update;
  if not found then raise exception 'Estimate locked or missing'; end if;

  select * into l from estimate_lines where id = p_line and estimate_id = r.estimate_id for update;
  if not found then raise exception 'Line not on this estimate'; end if;
  if fixer_line_revision(l) <> p_revision then
    raise exception 'Line changed since it was read; read it again';
  end if;

  if p_operation = 'delete' then
    if p_patch is not null and p_patch <> '{}'::jsonb then raise exception 'Delete takes an empty patch'; end if;
    if exists (select 1 from allowances where estimate_line_id = l.id) then
      raise exception 'This line has a Selections allowance; remove it in the builder';
    end if;
    delete from estimate_lines where id = l.id;
    insert into fixer_line_changes(operation_id, request_id, estimate_id, line_id, operation, before, after, instruction_quote)
      values (p_operation_id, p_request, r.estimate_id, l.id, 'delete', to_jsonb(l), null, p_instruction_quote);
    return jsonb_build_object('applied', true, 'operation', 'delete', 'line_id', l.id);
  end if;

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then
    raise exception 'Edit needs a patch';
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('quantity', 'markup_pct', 'notes', 'allowance') then
      raise exception 'Fixer may change only quantity, markup_pct, notes or allowance (got %)', k;
    end if;
  end loop;
  if p_patch ? 'quantity' then
    q := (p_patch->>'quantity')::numeric;
    if q is null or q < 0 or q > 99999999.9999 then raise exception 'quantity out of range'; end if;
  end if;
  if p_patch ? 'markup_pct' then
    m := (p_patch->>'markup_pct')::numeric;
    if m is null or m < 0 or m > 9999.99 then raise exception 'markup_pct out of range'; end if;
  end if;

  prior := to_jsonb(l);
  update estimate_lines set
    quantity   = case when p_patch ? 'quantity'   then q else quantity end,
    markup_pct = case when p_patch ? 'markup_pct' then m else markup_pct end,
    notes      = case when p_patch ? 'notes'      then p_patch->>'notes' else notes end,
    allowance  = case when p_patch ? 'allowance'  then p_patch->>'allowance' else allowance end,
    updated_at = now()
  where id = l.id
  returning * into l;

  insert into fixer_line_changes(operation_id, request_id, estimate_id, line_id, operation, before, after, instruction_quote)
    values (p_operation_id, p_request, r.estimate_id, l.id, 'edit', prior, to_jsonb(l), p_instruction_quote);
  return jsonb_build_object('applied', true, 'operation', 'edit', 'line_id', l.id,
    'revision', fixer_line_revision(l), 'after', jsonb_build_object(
      'quantity', l.quantity, 'markup_pct', l.markup_pct, 'notes', l.notes, 'allowance', l.allowance));
end $$;

revoke all on function public.read_fixer_estimate_lines(uuid, uuid) from public, anon, authenticated;
revoke all on function public.change_fixer_estimate_line(uuid, uuid, uuid, text, uuid, text, jsonb, text, boolean) from public, anon, authenticated;
revoke all on function public.fixer_valid_request(uuid, uuid) from public, anon, authenticated;
