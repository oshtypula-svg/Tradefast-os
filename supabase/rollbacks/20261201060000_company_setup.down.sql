-- Rolls back 20261201060000_company_setup.sql. Keeps every company; only the
-- request keys are lost.

drop function if exists public.create_company(text, text, public.hvac_category[], uuid,
  text, text, text, text, text, text);

create function public.create_company(
  company_name text,
  company_time_zone text,
  company_categories public.hvac_category[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  new_company uuid;
begin
  if caller is null then
    raise exception 'Sign in to create a company' using errcode = '42501';
  end if;

  insert into public.companies (name, time_zone, categories, created_by)
  values (company_name, company_time_zone, company_categories, caller)
  returning id into new_company;

  insert into public.company_memberships (company_id, user_id, role)
  values (new_company, caller, 'owner');

  return new_company;
end;
$$;

revoke all on function public.create_company(text, text, public.hvac_category[]) from public, anon;
grant execute on function public.create_company(text, text, public.hvac_category[]) to authenticated;

drop table if exists private.company_requests;
