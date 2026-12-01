-- Phase 02 step 1: accounts, companies, memberships and the audit log.
-- Rollback: supabase/rollbacks/20261201050000_accounts_and_companies.down.sql
--
-- Security model (docs/SECURITY.md, decision 0008):
-- * Row-level security is enabled on every table, and nothing is readable
--   without a policy that allows it (deny by default).
-- * Company data is visible only to active members of that company.
-- * Writes that must stay consistent (creating a company with its owner)
--   go through security-definer functions that check the caller.
-- * Every change to companies and memberships is written to an append-only
--   audit log that clients cannot read or change.

-- Schemas -------------------------------------------------------------------

-- Helper functions that policies call. Not exposed through the Data API.
create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Audit log. Not exposed through the Data API.
create schema audit;
revoke all on schema audit from public;
grant usage on schema audit to service_role;

-- Types ---------------------------------------------------------------------

-- The four HVAC business categories. All four are first-class.
create type public.hvac_category as enum (
  'residential_service',
  'installation',
  'new_construction_remodel',
  'commercial'
);

-- Roles a person can hold inside a company. Permissions per role arrive in
-- Phase 03. Customers (Phase 12) and platform admins are not company members.
create type public.company_role as enum (
  'owner',
  'general_manager',
  'office_manager',
  'dispatcher',
  'salesperson',
  'project_manager',
  'technician',
  'installer',
  'apprentice',
  'accountant',
  'subcontractor'
);

create type public.membership_status as enum ('active', 'suspended', 'removed');

-- Shared trigger functions --------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Tables --------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default ''
    check (char_length(display_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per account. Created automatically when an auth user is created.';

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  legal_name text check (char_length(legal_name) <= 200),
  time_zone text not null,
  categories public.hvac_category[] not null
    check (cardinality(categories) between 1 and 4),
  address_line1 text check (char_length(address_line1) <= 200),
  address_line2 text check (char_length(address_line2) <= 200),
  city text check (char_length(city) <= 100),
  region text check (char_length(region) <= 100),
  postal_code text check (char_length(postal_code) <= 20),
  country_code text not null default 'US' check (country_code ~ '^[A-Z]{2}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.companies is
  'A contractor business (tenant). Every tenant record references one company.';

create table public.company_memberships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.company_role not null,
  status public.membership_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, user_id)
);

create index company_memberships_user_id_idx
  on public.company_memberships (user_id) where status = 'active';

comment on table public.company_memberships is
  'Links an account to a company with one role. One account can belong to many companies.';

-- Platform staff. Kept apart from company memberships; only the service role
-- can read or change it. MFA is required for these accounts (step 7).
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table audit.events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid,
  company_id uuid,
  action text not null check (char_length(action) between 1 and 100),
  target_table text,
  target_id uuid,
  changes jsonb not null default '{}'::jsonb
);

create index audit_events_company_idx on audit.events (company_id, occurred_at desc);
create index audit_events_actor_idx on audit.events (actor_user_id, occurred_at desc);

comment on table audit.events is
  'Append-only. Rows can be inserted, never updated or deleted.';

-- Validation triggers -------------------------------------------------------

create function private.validate_company()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'Unknown time zone: %', new.time_zone using errcode = '22023';
  end if;
  if (select count(distinct c) from unnest(new.categories) as c) <> cardinality(new.categories) then
    raise exception 'Categories must not repeat' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger companies_validate
  before insert or update on public.companies
  for each row execute function private.validate_company();

create trigger companies_updated_at
  before update on public.companies
  for each row execute function private.set_updated_at();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create trigger company_memberships_updated_at
  before update on public.company_memberships
  for each row execute function private.set_updated_at();

-- A company must always keep at least one active owner.
create function private.keep_an_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected uuid := old.company_id;
begin
  -- The whole company is being deleted; nothing to protect.
  if tg_op = 'DELETE' and not exists (select 1 from public.companies where id = affected) then
    return old;
  end if;
  if old.role = 'owner' and old.status = 'active' then
    if not exists (
      select 1 from public.company_memberships m
      where m.company_id = affected
        and m.role = 'owner'
        and m.status = 'active'
        and m.id <> old.id
    ) and (tg_op = 'DELETE' or new.role <> 'owner' or new.status <> 'active') then
      raise exception 'A company must keep at least one active owner' using errcode = '23514';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger company_memberships_keep_owner
  before update or delete on public.company_memberships
  for each row execute function private.keep_an_owner();

-- Audit ---------------------------------------------------------------------

create function private.write_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_company uuid;
  row_id uuid;
  diff jsonb;
begin
  if tg_table_name = 'companies' then
    row_company := coalesce(new.id, old.id);
  else
    row_company := coalesce(new.company_id, old.company_id);
  end if;
  row_id := coalesce(new.id, old.id);

  if tg_op = 'INSERT' then
    diff := jsonb_build_object('new', to_jsonb(new));
  elsif tg_op = 'DELETE' then
    diff := jsonb_build_object('old', to_jsonb(old));
  else
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value)), '{}'::jsonb)
      into diff
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key <> 'updated_at';
  end if;

  insert into audit.events (actor_user_id, company_id, action, target_table, target_id, changes)
  values (auth.uid(), row_company, tg_table_name || '.' || lower(tg_op), tg_table_name, row_id, diff);
  return coalesce(new, old);
end;
$$;

create trigger companies_audit
  after insert or update or delete on public.companies
  for each row execute function private.write_audit();

create trigger company_memberships_audit
  after insert or update or delete on public.company_memberships
  for each row execute function private.write_audit();

create function private.block_audit_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Audit events cannot be changed or deleted' using errcode = '42501';
end;
$$;

create trigger events_append_only
  before update or delete on audit.events
  for each row execute function private.block_audit_changes();

create trigger events_no_truncate
  before truncate on audit.events
  for each statement execute function private.block_audit_changes();

-- New accounts --------------------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 120)
  );
  insert into audit.events (actor_user_id, action, target_table, target_id)
  values (new.id, 'account.created', 'users', new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Policy helpers ------------------------------------------------------------

-- True when the signed-in person is an active member of the company.
create function private.is_member(target_company uuid)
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

-- True when the signed-in person holds one of the roles in the company.
create function private.has_role(target_company uuid, allowed public.company_role[])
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

-- True when both accounts share at least one company where both are active.
create function private.shares_company(other_user uuid)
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

revoke all on function private.is_member(uuid) from public;
revoke all on function private.has_role(uuid, public.company_role[]) from public;
revoke all on function private.shares_company(uuid) from public;
grant execute on function private.is_member(uuid) to authenticated;
grant execute on function private.has_role(uuid, public.company_role[]) to authenticated;
grant execute on function private.shares_company(uuid) to authenticated;

-- Row-level security --------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_memberships enable row level security;
alter table public.platform_admins enable row level security;
alter table audit.events enable row level security;

-- Profiles: your own, and those of people you work with.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_company(id));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Companies: members read; owners and general managers edit the profile.
create policy companies_select on public.companies
  for select to authenticated
  using (private.is_member(id));

create policy companies_update on public.companies
  for update to authenticated
  using (private.has_role(id, array['owner', 'general_manager']::public.company_role[]))
  with check (private.has_role(id, array['owner', 'general_manager']::public.company_role[]));

-- Memberships: members see who else is in their company. Changes come in
-- Phase 03 (invitations and roles); until then only create_company adds rows.
create policy company_memberships_select on public.company_memberships
  for select to authenticated
  using (private.is_member(company_id));

-- platform_admins and audit.events have no policies: only the service role,
-- which bypasses row-level security, can read them.

-- Grants --------------------------------------------------------------------
-- New tables are not exposed automatically (auto_expose_new_tables: false).

revoke all on public.profiles, public.companies, public.company_memberships,
  public.platform_admins from anon, authenticated;
revoke all on audit.events from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

grant select on public.companies to authenticated;
grant update (name, legal_name, time_zone, categories, address_line1, address_line2,
  city, region, postal_code, country_code) on public.companies to authenticated;

grant select on public.company_memberships to authenticated;

grant all on public.profiles, public.companies, public.company_memberships,
  public.platform_admins to service_role;
grant select, insert on audit.events to service_role;

-- Creating a company ----------------------------------------------------------

-- Creates a company and makes the caller its owner, in one transaction.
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
