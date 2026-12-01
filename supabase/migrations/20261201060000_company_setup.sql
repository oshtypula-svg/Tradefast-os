-- Phase 02 step 6: company setup.
--
-- create_company now takes the address too, so a new company is set up in one
-- transaction, and an optional request key so a retried request (a timeout,
-- a double tap, an offline replay) returns the company it already made
-- instead of making a second one.

-- Request keys live outside the Data API, in the private schema.
create table private.company_requests (
  created_by uuid not null references auth.users (id) on delete cascade,
  request_key uuid not null,
  company_id uuid not null references public.companies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (created_by, request_key)
);

alter table private.company_requests enable row level security;
revoke all on private.company_requests from public, anon, authenticated;

comment on table private.company_requests is
  'Idempotency keys for create_company: one company per creator and key.';

drop function public.create_company(text, text, public.hvac_category[]);

create function public.create_company(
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

revoke all on function public.create_company(text, text, public.hvac_category[], uuid,
  text, text, text, text, text, text) from public, anon;
grant execute on function public.create_company(text, text, public.hvac_category[], uuid,
  text, text, text, text, text, text) to authenticated;
