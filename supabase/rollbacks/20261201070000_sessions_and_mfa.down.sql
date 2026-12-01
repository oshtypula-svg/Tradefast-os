-- Rolls back 20261201070000_sessions_and_mfa.sql: puts back the step 6
-- helpers, policy and create_company. Signed-out tokens then work again until
-- they expire, and owners can edit the profile without two-step sign-in.

drop function if exists public.revoke_session(uuid);
drop function if exists public.my_sessions();
drop function if exists public.session_status();

create or replace function public.create_company(
  company_name text,
  company_time_zone text,
  company_categories public.hvac_category[],
  company_request_key uuid default null,
  company_address_line1 text default null,
  company_address_line2 text default null,
  company_city text default null,
  company_region text default null,
  company_postal_code text default null,
  company_country_code text default 'US'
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

  if company_request_key is not null then
    -- Serialise retries of the same request so only one can insert.
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(caller::text || company_request_key::text, 0));
    select r.company_id into new_company
      from private.company_requests r
      where r.created_by = caller and r.request_key = company_request_key;
    if found then
      return new_company;
    end if;
  end if;

  insert into public.companies (name, time_zone, categories, created_by,
    address_line1, address_line2, city, region, postal_code, country_code)
  values (company_name, company_time_zone, company_categories, caller,
    nullif(btrim(company_address_line1), ''), nullif(btrim(company_address_line2), ''),
    nullif(btrim(company_city), ''), nullif(btrim(company_region), ''),
    nullif(btrim(company_postal_code), ''),
    coalesce(nullif(upper(btrim(company_country_code)), ''), 'US'))
  returning id into new_company;

  insert into public.company_memberships (company_id, user_id, role)
  values (new_company, caller, 'owner');

  if company_request_key is not null then
    insert into private.company_requests (created_by, request_key, company_id)
    values (caller, company_request_key, new_company);
  end if;

  return new_company;
end;
$$;

drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies
  for update to authenticated
  using (private.has_role(id, array['owner', 'general_manager']::public.company_role[]))
  with check (private.has_role(id, array['owner', 'general_manager']::public.company_role[]));

create or replace function private.is_member(target_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.company_memberships m
    where m.company_id = target_company
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function private.has_role(target_company uuid, allowed public.company_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.company_memberships m
    where m.company_id = target_company
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any (allowed)
  );
$$;

create or replace function private.shares_company(other_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_memberships mine
    join public.company_memberships theirs on theirs.company_id = mine.company_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = other_user
      and theirs.status = 'active'
  );
$$;

drop function if exists private.is_aal2();
drop function if exists private.session_active();
