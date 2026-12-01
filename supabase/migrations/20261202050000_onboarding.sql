-- Phase 03 step 6: onboarding.
--
-- After making a company, the owner walks through services, workspace, team,
-- import and settings. Every step after the company can be skipped and done
-- later from a checklist. Progress is per company, so anyone who can change
-- the company (company.edit) sees the same checklist.

create type public.onboarding_step as enum
  ('company', 'services', 'workspace', 'team', 'import', 'settings');
create type public.onboarding_status as enum ('done', 'skipped');
create type public.measurement_units as enum ('imperial', 'metric');

-- Services: the area the company works in. Settings: how customers reach
-- it and which units it measures in.
alter table public.companies
  add column service_radius_miles int check (service_radius_miles between 1 and 500),
  add column service_postal_codes text[] not null default '{}'
    check (cardinality(service_postal_codes) <= 200),
  add column phone text check (char_length(phone) <= 30),
  add column contact_email text check (char_length(contact_email) <= 254),
  add column website text check (char_length(website) <= 200),
  add column units public.measurement_units not null default 'imperial';

comment on column public.companies.service_postal_codes is
  'ZIP or postal codes the company serves, upper case, each 3 to 10 characters.';

-- Each entry is a postal code; checked here because array checks can't loop.
create function private.check_service_postal_codes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.service_postal_codes) c where c !~ '^[A-Z0-9][A-Z0-9 -]{1,8}[A-Z0-9]$'
  ) then
    raise exception 'Postal codes are 3 to 10 letters and numbers' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger companies_check_postal_codes
  before insert or update of service_postal_codes on public.companies
  for each row execute function private.check_service_postal_codes();

grant update (service_radius_miles, service_postal_codes, phone, contact_email, website, units)
  on public.companies to authenticated;

create table public.company_onboarding (
  id uuid not null default gen_random_uuid() unique,
  company_id uuid not null references public.companies (id) on delete cascade,
  step public.onboarding_step not null,
  status public.onboarding_status not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (company_id, step)
);

comment on table public.company_onboarding is
  'Which onboarding steps a company has done or skipped. A missing row is still to do.';

alter table public.company_onboarding enable row level security;
create policy company_onboarding_select on public.company_onboarding
  for select to authenticated
  using (private.can(company_id, 'company.edit'));
revoke all on public.company_onboarding from anon, authenticated;
grant select on public.company_onboarding to authenticated;
grant all on public.company_onboarding to service_role;

create trigger company_onboarding_audit
  after insert or update or delete on public.company_onboarding
  for each row execute function private.write_audit();

-- Making a company is the first step.
create function private.start_onboarding()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.company_onboarding (company_id, step, status, updated_by)
  values (new.id, 'company', 'done', new.created_by);
  return new;
end;
$$;

create trigger companies_start_onboarding
  after insert on public.companies
  for each row execute function private.start_onboarding();

-- Companies made before this step have done the company step.
insert into public.company_onboarding (company_id, step, status, updated_by)
select id, 'company', 'done', created_by from public.companies
on conflict do nothing;

-- Marks a step done or skipped; null puts it back on the list. Safe to repeat.
create function public.set_onboarding_step(
  target_company uuid,
  target_step public.onboarding_step,
  new_status public.onboarding_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can(target_company, 'company.edit') then
    raise exception 'You can''t change the company setup' using errcode = '42501';
  end if;
  if target_step = 'company' then
    raise exception 'The company step is done when the company is made' using errcode = '22023';
  end if;
  if new_status is null then
    delete from public.company_onboarding where company_id = target_company and step = target_step;
  else
    insert into public.company_onboarding (company_id, step, status, updated_by)
    values (target_company, target_step, new_status, (select auth.uid()))
    on conflict (company_id, step) do update
      set status = excluded.status, updated_by = excluded.updated_by, updated_at = now()
      where company_onboarding.status is distinct from excluded.status;
  end if;
end;
$$;

revoke all on function private.start_onboarding() from public;
revoke all on function private.check_service_postal_codes() from public;
revoke all on function public.set_onboarding_step(uuid, public.onboarding_step,
  public.onboarding_status) from public, anon;
grant execute on function public.set_onboarding_step(uuid, public.onboarding_step,
  public.onboarding_status) to authenticated;
