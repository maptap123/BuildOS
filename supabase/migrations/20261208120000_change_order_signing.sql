-- Change Orders signed on the Customer Page (roadmap step 4, 2026-12-08).
-- The Homeowner signs a Change Order the same way as the Contract: e-sign consent, typed
-- name, drawn signature. Once signed it is frozen, like a signed Contract.

alter table public.change_orders
  add column if not exists signers jsonb,
  add column if not exists signed_at timestamptz,
  add column if not exists signed_ip text,
  add column if not exists signed_user_agent text,
  add column if not exists consent_text text,
  add column if not exists wording_snapshot jsonb,
  add column if not exists pdf_path text,
  add column if not exists document_id uuid references public.documents(id) on delete set null,
  add column if not exists emailed_at timestamptz,
  add column if not exists email_error text;

create or replace function public.change_orders_lock_signed() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    -- A signed Change Order goes only with its whole Job (Trash purge), never on its own.
    if old.signed_at is not null and exists (select 1 from public.jobs where id = old.job_id) then
      raise exception 'This change order was signed by the customer and can''t be deleted. Make a new change order instead.';
    end if;
    return old;
  end if;
  if old.signed_at is not null then
    if new.status is distinct from old.status
       or new.title is distinct from old.title
       or new.description is distinct from old.description
       or new.type is distinct from old.type
       or new.amount is distinct from old.amount
       or new.job_id is distinct from old.job_id
       or new.co_number is distinct from old.co_number
       or new.signers is distinct from old.signers
       or new.signed_at is distinct from old.signed_at
       or new.wording_snapshot is distinct from old.wording_snapshot
       or new.client_approved_at is distinct from old.client_approved_at then
      raise exception 'This change order was signed by the customer and can no longer be changed. Make a new change order instead.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists change_orders_lock_signed on public.change_orders;
create trigger change_orders_lock_signed before update or delete on public.change_orders
for each row execute function public.change_orders_lock_signed();

-- A Change Order can be an item on the Customer Page.
alter table public.customer_page_items
  add column if not exists change_order_id uuid references public.change_orders(id) on delete cascade;

alter table public.customer_page_items drop constraint if exists customer_page_items_kind_check;
alter table public.customer_page_items add constraint customer_page_items_kind_check
  check (kind in ('proposal', 'contract', 'update', 'change_order'));

alter table public.customer_page_items drop constraint if exists customer_page_items_check;
alter table public.customer_page_items add constraint customer_page_items_check check (
  (kind = 'proposal'     and proposal_page_id is not null and contract_id is null and update_id is null and change_order_id is null) or
  (kind = 'contract'     and contract_id is not null and proposal_page_id is null and update_id is null and change_order_id is null) or
  (kind = 'update'       and update_id is not null and proposal_page_id is null and contract_id is null and change_order_id is null) or
  (kind = 'change_order' and change_order_id is not null and proposal_page_id is null and contract_id is null and update_id is null)
);

create unique index if not exists customer_page_items_change_order_uniq
  on public.customer_page_items (customer_page_id, change_order_id) where change_order_id is not null;
