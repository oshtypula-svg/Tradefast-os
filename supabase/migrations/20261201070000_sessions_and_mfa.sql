-- Phase 02 step 7: signed-in devices and two-step sign-in.
--
-- 1. A signed-out device stops working at once. Access tokens are signed and
--    stay valid until they expire (up to an hour), so every data check now
--    also asks whether the token's session still exists.
-- 2. People can list the devices signed in to their account and sign any of
--    them out.
-- 3. Owners need two-step sign-in (aal2) to change the company profile.

-- Helpers --------------------------------------------------------------------

-- True while the session named in the caller's token has not been signed out.
create function private.session_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
      and s.user_id = (select auth.uid())
      and (s.not_after is null or s.not_after > now())
  );
$$;

-- True when the caller passed two-step sign-in in this session.
create function private.is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
$$;

-- The existing policy helpers now also require a live session.
create or replace function private.is_member(target_company uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.session_active() and exists (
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
  select private.session_active() and exists (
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
  select private.session_active() and exists (
    select 1
    from public.company_memberships mine
    join public.company_memberships theirs on theirs.company_id = mine.company_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = other_user
      and theirs.status = 'active'
  );
$$;

-- Owners edit the company profile only after two-step sign-in.
drop policy companies_update on public.companies;
create policy companies_update on public.companies
  for update to authenticated
  using (
    private.has_role(id, array['general_manager']::public.company_role[])
    or (private.has_role(id, array['owner']::public.company_role[]) and private.is_aal2())
  )
  with check (
    private.has_role(id, array['general_manager']::public.company_role[])
    or (private.has_role(id, array['owner']::public.company_role[]) and private.is_aal2())
  );

-- A signed-out session cannot create companies either.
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
  if caller is null or not private.session_active() then
    raise exception 'Sign in to create a company' using errcode = '42501';
  end if;

  if company_request_key is not null then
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

-- Session functions for the API ------------------------------------------------

-- Whether the caller's session is still signed in, and its assurance level.
create function public.session_status()
returns table (active boolean, aal text)
language sql
stable
security definer
set search_path = ''
as $$
  select private.session_active(), coalesce((select auth.jwt()) ->> 'aal', 'aal1');
$$;

-- The devices signed in to the caller's account, newest activity first.
create function public.my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  user_agent text,
  ip text,
  aal text,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at),
    s.user_agent,
    host(s.ip),
    coalesce(s.aal::text, 'aal1'),
    s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
  from auth.sessions s
  where s.user_id = (select auth.uid())
    and private.session_active()
    and (s.not_after is null or s.not_after > now())
  order by 3 desc;
$$;

-- Signs one of the caller's own devices out. Its refresh tokens go with it,
-- and every data check refuses its access token from now on.
create function public.revoke_session(target_session uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  removed int;
begin
  if caller is null or not private.session_active() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  delete from auth.sessions where id = target_session and user_id = caller;
  get diagnostics removed = row_count;
  if removed > 0 then
    insert into audit.events (actor_user_id, action, target_table, target_id)
    values (caller, 'session.revoked', 'auth.sessions', target_session);
  end if;
  return removed > 0;
end;
$$;

revoke all on function public.session_status() from public, anon;
revoke all on function public.my_sessions() from public, anon;
revoke all on function public.revoke_session(uuid) from public, anon;
grant execute on function public.session_status() to authenticated;
grant execute on function public.my_sessions() to authenticated;
grant execute on function public.revoke_session(uuid) to authenticated;

revoke all on function private.session_active() from public;
revoke all on function private.is_aal2() from public;
grant execute on function private.session_active() to authenticated;
grant execute on function private.is_aal2() to authenticated;
