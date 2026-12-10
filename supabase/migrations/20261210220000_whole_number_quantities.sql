-- Estimate quantities are always whole numbers (August, 2026-12-10).
-- Takeoffs like 541.3333 SF read badly on proposals. Every writer (builder,
-- Fixer, imports) goes through this trigger, so the rule can't be skipped.
-- Rounds UP so material is never short.

create or replace function public.round_quantity_up()
returns trigger
language plpgsql
as $$
begin
  if new.quantity is not null then
    new.quantity := ceil(new.quantity);
  end if;
  return new;
end;
$$;

drop trigger if exists estimate_lines_round_quantity on public.estimate_lines;
create trigger estimate_lines_round_quantity
  before insert or update of quantity on public.estimate_lines
  for each row execute function public.round_quantity_up();

drop trigger if exists estimate_line_proposals_round_quantity on public.estimate_line_proposals;
create trigger estimate_line_proposals_round_quantity
  before insert or update of quantity on public.estimate_line_proposals
  for each row execute function public.round_quantity_up();

-- Fix existing lines on estimates nobody has signed or locked.
update public.estimate_lines el
   set quantity = ceil(el.quantity)
  from public.estimates e
 where e.id = el.estimate_id
   and el.quantity <> ceil(el.quantity)
   and coalesce(e.is_locked, false) = false
   and e.client_signature is null;

update public.estimate_line_proposals
   set quantity = ceil(quantity)
 where quantity <> ceil(quantity);
