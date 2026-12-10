-- One rule for a new Job's number, used by "New Job" and by converting a Lead.
-- It used to be "count of jobs + 1", which repeats a number already taken once any job is
-- deleted for good (the trash purge), and the unique index then refuses the new job.
-- Now: one more than the highest JDC-YYYY-NNN number or the job count, whichever is larger,
-- so the next number today is the same as before (302) and it can never repeat.
create or replace function public.next_job_number()
returns text
language sql
stable
set search_path to 'public'
as $$
  select 'JDC-' || extract(year from current_date)::int || '-' || lpad((greatest(
    coalesce(max((regexp_match(job_number, '^JDC-\d{4}-(\d+)$'))[1]::int), 0),
    count(*)
  ) + 1)::text, 3, '0')
  from jobs
$$;

revoke all on function public.next_job_number() from public, anon;
grant execute on function public.next_job_number() to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.ensure_lead_conversion_job(p_lead_id uuid, p_actor uuid, p_seed jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l leads%rowtype; j jobs%rowtype; num text;
begin
  if not exists(select 1 from users u join user_permissions p on p.user_id=u.id where u.id=p_actor and u.is_active and p.module='jobs' and p.can_create) then raise exception 'Job creation permission required'; end if;
  select * into l from leads where id=p_lead_id for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if l.converted_job_id is not null then
    select * into j from jobs where id=l.converted_job_id;
    if j.id is null then raise exception 'Converted job missing'; end if;
    return to_jsonb(j);
  end if;
  -- Recover an old partial conversion, but never guess between existing jobs.
  if (select count(*) from jobs where lead_id=p_lead_id)>1 then raise exception 'Several jobs exist for this lead; office review required'; end if;
  select * into j from jobs where lead_id=p_lead_id limit 1;
  if j.id is null then
    perform pg_advisory_xact_lock(hashtextextended('buildos-conversion-job-number',0));
    num := next_job_number();
    insert into jobs(job_number,name,description,client_name,client_email,client_phone,site_address,status,contract_amount,estimated_cost,tags,lead_id,created_by,qb_sync_status,closeout_checklist)
    values(num,coalesce(nullif(trim(p_seed->>'name'),''),trim(l.title)),coalesce(p_seed->>'description',nullif(trim(l.notes),'')),
      coalesce(nullif(trim(l.client_name),''),'Unknown'),nullif(trim(l.client_email),''),nullif(trim(l.client_phone),''),coalesce(nullif(trim(l.address),''),'TBD'),
      case when p_seed->>'status'='active' then 'active' else 'presale' end,
      coalesce((p_seed->>'contract_amount')::numeric,l.estimated_value),(p_seed->>'estimated_cost')::numeric,'{}',l.id,p_actor,'not_synced','{}') returning * into j;
  end if;
  update leads set converted_job_id=j.id,status='won' where id=l.id;
  return to_jsonb(j);
end $function$;
