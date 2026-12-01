-- Phase 04 step 1: customer accounts, contacts and service locations
-- (decision 0021).
--
-- A customer is an account of one of six kinds. It has contacts (one
-- primary), a billing address and service locations, the sites where work
-- happens and equipment lives. People with the "assigned" record scope see
-- only customers they are assigned to; jobs add "customers of my jobs" in
-- Phase 07. Customers are archived rather than deleted; deleting needs
-- customers.delete.

create type public.customer_kind as enum (
  'residential', 'builder', 'general_contractor', 'landlord', 'property_manager', 'commercial'
);
create type public.record_status as enum ('active', 'archived');

-- Tags: at most 20, each 1 to 40 characters, no duplicates.
create function private.tags_ok(tags text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(tags) <= 20
    and not exists (select 1 from unnest(tags) t where char_length(btrim(t)) not between 1 and 40)
    and cardinality(tags) = (select count(distinct lower(t)) from unnest(tags) t);
$$;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind public.customer_kind not null default 'residential',
  name text not null check (char_length(btrim(name)) between 1 and 200),
  status public.record_status not null default 'active',
  tags text[] not null default '{}' check (private.tags_ok(tags)),
  lead_source text check (char_length(lead_source) <= 60),
  billing_line1 text check (char_length(billing_line1) <= 200),
  billing_line2 text check (char_length(billing_line2) <= 200),
  billing_city text check (char_length(billing_city) <= 100),
  billing_region text check (char_length(billing_region) <= 100),
  billing_postal_code text check (char_length(billing_postal_code) <= 20),
  billing_country_code text not null default 'US' check (billing_country_code ~ '^[A-Z]{2}$'),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  request_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, created_by, request_key)
);

create index customers_company_name_idx on public.customers (company_id, lower(name));
create index customers_company_updated_idx on public.customers (company_id, updated_at desc);

comment on table public.customers is
  'Customer accounts. Made through create_customer; changed through the Data API under row-level security.';

create table public.customer_contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  customer_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  title text check (char_length(title) <= 80),
  phone text check (phone ~ '^[+0-9 ().-]{7,30}$'),
  phone_digits text generated always as (regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g')) stored,
  email text check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  is_primary boolean not null default false,
  request_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  unique (company_id, request_key)
);

create unique index customer_contacts_one_primary
  on public.customer_contacts (customer_id) where is_primary;
create index customer_contacts_customer_idx on public.customer_contacts (customer_id);
create index customer_contacts_phone_idx on public.customer_contacts (company_id, phone_digits);
create index customer_contacts_email_idx on public.customer_contacts (company_id, lower(email));

create table public.service_locations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  customer_id uuid not null,
  name text check (char_length(name) <= 120),
  address_line1 text not null check (char_length(btrim(address_line1)) between 1 and 200),
  address_line2 text check (char_length(address_line2) <= 200),
  city text check (char_length(city) <= 100),
  region text check (char_length(region) <= 100),
  postal_code text check (char_length(postal_code) <= 20),
  country_code text not null default 'US' check (country_code ~ '^[A-Z]{2}$'),
  -- Gate codes, parking, pets: kept with the site for the people sent there.
  access_notes text check (char_length(access_notes) <= 1000),
  status public.record_status not null default 'active',
  request_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  unique (company_id, request_key)
);

create index service_locations_customer_idx on public.service_locations (customer_id);
create index service_locations_address_idx
  on public.service_locations (company_id, upper(postal_code), lower(address_line1));

comment on column public.service_locations.access_notes is
  'Gate codes and similar. Visible to everyone who can see the customer.';

-- Who a customer is assigned to, for people with the "assigned" record scope.
create table public.customer_assignments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  customer_id uuid not null,
  membership_id uuid not null,
  created_at timestamptz not null default now(),
  unique (customer_id, membership_id),
  foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete cascade,
  foreign key (membership_id, company_id)
    references public.company_memberships (id, company_id) on delete cascade
);

create index customer_assignments_membership_idx on public.customer_assignments (membership_id);

-- Triggers ------------------------------------------------------------------

create trigger customers_updated_at
  before update on public.customers
  for each row execute function private.set_updated_at();
create trigger customer_contacts_updated_at
  before update on public.customer_contacts
  for each row execute function private.set_updated_at();
create trigger service_locations_updated_at
  before update on public.service_locations
  for each row execute function private.set_updated_at();

create trigger customers_audit
  after insert or update or delete on public.customers
  for each row execute function private.write_audit();
create trigger customer_contacts_audit
  after insert or update or delete on public.customer_contacts
  for each row execute function private.write_audit();
create trigger service_locations_audit
  after insert or update or delete on public.service_locations
  for each row execute function private.write_audit();
create trigger customer_assignments_audit
  after insert or update or delete on public.customer_assignments
  for each row execute function private.write_audit();

-- Archiving stamps the time; restoring clears it. Tags are trimmed.
create function private.customer_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  new.tags := coalesce((select array_agg(btrim(t)) from unnest(new.tags) t), '{}');
  if new.status = 'archived' and (tg_op = 'INSERT' or old.status <> 'archived') then
    new.archived_at := now();
  elsif new.status = 'active' then
    new.archived_at := null;
  end if;
  return new;
end;
$$;

create trigger customers_before_write
  before insert or update on public.customers
  for each row execute function private.customer_before_write();

-- One primary contact: making one primary makes the others not.
create function private.one_primary_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_primary then
    update public.customer_contacts
       set is_primary = false
     where customer_id = new.customer_id and id <> new.id and is_primary;
  end if;
  return new;
end;
$$;

create trigger customer_contacts_one_primary
  before insert or update of is_primary on public.customer_contacts
  for each row execute function private.one_primary_contact();

-- Record scope ------------------------------------------------------------------

-- The caller's active membership in a company, or null.
create function private.my_membership(target_company uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.company_memberships m
  where m.company_id = target_company
    and m.user_id = (select auth.uid())
    and m.status = 'active';
$$;

-- The caller's record scope: owners see everything; others use their own,
-- their custom role's or their built-in role's scope, in that order.
create function private.record_scope(target_company uuid)
returns public.record_scope
language sql
stable
security definer
set search_path = ''
as $$
  select case when m.role = 'owner' then 'all'::public.record_scope
    else coalesce(m.record_scope, r.record_scope, t.record_scope) end
  from public.company_memberships m
  join public.role_templates t on t.role = m.role
  left join public.custom_roles r on r.id = m.custom_role_id and m.role <> 'owner'
  where m.company_id = target_company
    and m.user_id = (select auth.uid())
    and m.status = 'active';
$$;

-- True when the caller may see the customer: customers.view, and either the
-- "all" scope or an assignment to them.
create function private.sees_customer(target_company uuid, target_customer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can(target_company, 'customers.view')
    and (
      private.record_scope(target_company) = 'all'
      or exists (
        select 1 from public.customer_assignments a
        where a.customer_id = target_customer
          and a.company_id = target_company
          and a.membership_id = private.my_membership(target_company)
      )
    );
$$;

-- Policies ----------------------------------------------------------------------

alter table public.customers enable row level security;
alter table public.customer_contacts enable row level security;
alter table public.service_locations enable row level security;
alter table public.customer_assignments enable row level security;

create policy customers_select on public.customers
  for select to authenticated
  using (private.sees_customer(company_id, id));
create policy customers_update on public.customers
  for update to authenticated
  using (private.sees_customer(company_id, id) and private.can(company_id, 'customers.edit'))
  with check (private.can(company_id, 'customers.edit'));
create policy customers_delete on public.customers
  for delete to authenticated
  using (private.sees_customer(company_id, id) and private.can(company_id, 'customers.delete'));

create policy customer_contacts_select on public.customer_contacts
  for select to authenticated
  using (private.sees_customer(company_id, customer_id));
create policy customer_contacts_insert on public.customer_contacts
  for insert to authenticated
  with check (private.sees_customer(company_id, customer_id)
    and private.can(company_id, 'customers.edit'));
create policy customer_contacts_update on public.customer_contacts
  for update to authenticated
  using (private.sees_customer(company_id, customer_id)
    and private.can(company_id, 'customers.edit'))
  with check (private.can(company_id, 'customers.edit'));
create policy customer_contacts_delete on public.customer_contacts
  for delete to authenticated
  using (private.sees_customer(company_id, customer_id)
    and private.can(company_id, 'customers.edit'));

create policy service_locations_select on public.service_locations
  for select to authenticated
  using (private.sees_customer(company_id, customer_id));
create policy service_locations_insert on public.service_locations
  for insert to authenticated
  with check (private.sees_customer(company_id, customer_id)
    and private.can(company_id, 'customers.edit'));
create policy service_locations_update on public.service_locations
  for update to authenticated
  using (private.sees_customer(company_id, customer_id)
    and private.can(company_id, 'customers.edit'))
  with check (private.can(company_id, 'customers.edit'));

create policy customer_assignments_select on public.customer_assignments
  for select to authenticated
  using (private.sees_customer(company_id, customer_id));
create policy customer_assignments_insert on public.customer_assignments
  for insert to authenticated
  with check (private.can(company_id, 'customers.edit')
    and private.record_scope(company_id) = 'all');
create policy customer_assignments_delete on public.customer_assignments
  for delete to authenticated
  using (private.can(company_id, 'customers.edit')
    and private.record_scope(company_id) = 'all');

revoke all on public.customers, public.customer_contacts, public.service_locations,
  public.customer_assignments from anon, authenticated;
grant select, delete on public.customers to authenticated;
grant update (kind, name, status, tags, lead_source, billing_line1, billing_line2, billing_city,
  billing_region, billing_postal_code, billing_country_code) on public.customers to authenticated;
grant select, delete on public.customer_contacts to authenticated;
grant insert (company_id, customer_id, name, title, phone, email, is_primary, request_key)
  on public.customer_contacts to authenticated;
grant update (name, title, phone, email, is_primary) on public.customer_contacts to authenticated;
grant select on public.service_locations to authenticated;
grant insert (company_id, customer_id, name, address_line1, address_line2, city, region,
  postal_code, country_code, access_notes, request_key)
  on public.service_locations to authenticated;
grant update (name, address_line1, address_line2, city, region, postal_code, country_code,
  access_notes, status) on public.service_locations to authenticated;
grant select, insert, delete on public.customer_assignments to authenticated;
grant all on public.customers, public.customer_contacts, public.service_locations,
  public.customer_assignments to service_role;

-- Functions ---------------------------------------------------------------------

-- Makes a customer with its contacts and service locations in one step. The
-- same request key returns the same customer. People with the "assigned"
-- scope are assigned to the customers they make, so they can see them.
create function public.create_customer(target_company uuid, customer jsonb, run_request_key uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  made uuid;
  c jsonb;
  l jsonb;
  i int := 0;
begin
  if not private.can(target_company, 'customers.edit') then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select id into made from public.customers
   where company_id = target_company and created_by = me and request_key = run_request_key;
  if made is not null then
    return made;
  end if;

  insert into public.customers (company_id, kind, name, tags, lead_source, billing_line1,
      billing_line2, billing_city, billing_region, billing_postal_code, billing_country_code,
      created_by, request_key)
  values (
    target_company,
    coalesce((customer ->> 'kind')::public.customer_kind, 'residential'),
    customer ->> 'name',
    coalesce((select array_agg(t) from jsonb_array_elements_text(customer -> 'tags') t), '{}'),
    customer ->> 'leadSource',
    customer ->> 'billingLine1',
    customer ->> 'billingLine2',
    customer ->> 'billingCity',
    customer ->> 'billingRegion',
    customer ->> 'billingPostalCode',
    coalesce(customer ->> 'billingCountryCode', 'US'),
    me,
    run_request_key)
  returning id into made;

  for c in select * from jsonb_array_elements(coalesce(customer -> 'contacts', '[]'::jsonb)) loop
    i := i + 1;
    insert into public.customer_contacts (company_id, customer_id, name, title, phone, email,
        is_primary, request_key)
    values (target_company, made, c ->> 'name', c ->> 'title', c ->> 'phone', c ->> 'email',
      coalesce((c ->> 'isPrimary')::boolean, i = 1), gen_random_uuid());
  end loop;

  for l in select * from jsonb_array_elements(coalesce(customer -> 'locations', '[]'::jsonb)) loop
    insert into public.service_locations (company_id, customer_id, name, address_line1,
        address_line2, city, region, postal_code, country_code, access_notes, request_key)
    values (target_company, made, l ->> 'name', l ->> 'addressLine1', l ->> 'addressLine2',
      l ->> 'city', l ->> 'region', l ->> 'postalCode', coalesce(l ->> 'countryCode', 'US'),
      l ->> 'accessNotes', gen_random_uuid());
  end loop;

  if private.record_scope(target_company) = 'assigned' then
    insert into public.customer_assignments (company_id, customer_id, membership_id)
    values (target_company, made, private.my_membership(target_company));
  end if;

  return made;
end;
$$;

-- Who a customer is assigned to, with names. Names come from profiles,
-- which people without team.view can't list, so this runs as definer and
-- checks that the caller can see the customer.
create function private.customer_assignees(target_company uuid, target_customer uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'membershipId', a.membership_id,
      'name', coalesce(nullif(p.display_name, ''), 'Team member'))
    order by p.display_name), '[]'::jsonb)
  from public.customer_assignments a
  join public.company_memberships m on m.id = a.membership_id
  left join public.profiles p on p.id = m.user_id
  where a.customer_id = target_customer
    and a.company_id = target_company
    and private.sees_customer(target_company, target_customer);
$$;

-- One customer with contacts, locations and assignees, or null when the
-- caller can't see it.
create function public.customer_detail(target_company uuid, target_customer uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id,
    'kind', c.kind,
    'name', c.name,
    'status', c.status,
    'tags', to_jsonb(c.tags),
    'leadSource', c.lead_source,
    'billing', jsonb_build_object(
      'line1', c.billing_line1, 'line2', c.billing_line2, 'city', c.billing_city,
      'region', c.billing_region, 'postalCode', c.billing_postal_code,
      'countryCode', c.billing_country_code),
    'archivedAt', c.archived_at,
    'createdAt', c.created_at,
    'updatedAt', c.updated_at,
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', k.id, 'name', k.name, 'title', k.title, 'phone', k.phone, 'email', k.email,
          'isPrimary', k.is_primary)
        order by k.is_primary desc, k.created_at)
      from public.customer_contacts k where k.customer_id = c.id), '[]'::jsonb),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', l.id, 'name', l.name, 'addressLine1', l.address_line1,
          'addressLine2', l.address_line2, 'city', l.city, 'region', l.region,
          'postalCode', l.postal_code, 'countryCode', l.country_code,
          'accessNotes', l.access_notes, 'status', l.status)
        order by l.status, l.created_at)
      from public.service_locations l where l.customer_id = c.id), '[]'::jsonb),
    'assignees', private.customer_assignees(c.company_id, c.id)
  )
  from public.customers c
  where c.company_id = target_company and c.id = target_customer;
$$;

-- A page of customers the caller can see. Searches the name, contacts'
-- names, phones and emails, and location addresses.
create function public.search_customers(
  target_company uuid,
  query text default null,
  only_kind public.customer_kind default null,
  only_status public.record_status default 'active',
  sort_by text default 'name',
  page_size int default 25,
  page_offset int default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select nullif(btrim(query), '') as text,
      nullif(regexp_replace(coalesce(query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  found as (
    select c.* from public.customers c, q
    where c.company_id = target_company
      and (only_kind is null or c.kind = only_kind)
      and (only_status is null or c.status = only_status)
      and (q.text is null
        or c.name ilike '%' || q.text || '%'
        or exists (select 1 from public.customer_contacts k
          where k.customer_id = c.id
            and (k.name ilike '%' || q.text || '%'
              or k.email ilike '%' || q.text || '%'
              or (char_length(q.digits) >= 4 and k.phone_digits like '%' || q.digits || '%')))
        or exists (select 1 from public.service_locations l
          where l.customer_id = c.id
            and (l.address_line1 ilike '%' || q.text || '%'
              or l.city ilike '%' || q.text || '%'
              or l.postal_code ilike q.text || '%'))
        or exists (select 1 from unnest(c.tags) t where lower(t) = lower(q.text)))
  ),
  page as (
    select * from found
    order by
      case when sort_by = 'name' then lower(name) end,
      case when sort_by = 'updated' then updated_at end desc,
      case when sort_by = 'created' then created_at end desc,
      id
    limit least(greatest(page_size, 1), 100)
    offset greatest(page_offset, 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from found),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id,
          'kind', p.kind,
          'name', p.name,
          'status', p.status,
          'tags', to_jsonb(p.tags),
          'primaryContact', (
            select jsonb_build_object('name', k.name, 'phone', k.phone, 'email', k.email)
            from public.customer_contacts k
            where k.customer_id = p.id
            order by k.is_primary desc, k.created_at limit 1),
          'firstLocation', (
            select jsonb_build_object('addressLine1', l.address_line1, 'city', l.city,
              'region', l.region, 'postalCode', l.postal_code)
            from public.service_locations l
            where l.customer_id = p.id and l.status = 'active'
            order by l.created_at limit 1),
          'locationCount', (
            select count(*) from public.service_locations l
            where l.customer_id = p.id and l.status = 'active'),
          'updatedAt', p.updated_at)
        order by
          case when sort_by = 'name' then lower(p.name) end,
          case when sort_by = 'updated' then p.updated_at end desc,
          case when sort_by = 'created' then p.created_at end desc,
          p.id)
      from page p), '[]'::jsonb)
  );
$$;

-- Customers the caller can see that share a phone, email or address with
-- what is being typed. A warning only: real customers share these.
create function public.customer_duplicates(
  target_company uuid,
  phone text default null,
  email text default null,
  address_line1 text default null,
  postal_code text default null,
  except_customer uuid default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with want as (
    select right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) as digits,
      lower(nullif(btrim(email), '')) as email,
      lower(nullif(btrim(address_line1), '')) as line1,
      upper(nullif(btrim(postal_code), '')) as postal
  ),
  matches as (
    select k.customer_id, 'phone' as reason from public.customer_contacts k, want w
      where k.company_id = target_company and char_length(w.digits) >= 7
        and right(k.phone_digits, 10) = w.digits
    union
    select k.customer_id, 'email' from public.customer_contacts k, want w
      where k.company_id = target_company and w.email is not null and lower(k.email) = w.email
    union
    select l.customer_id, 'address' from public.service_locations l, want w
      where l.company_id = target_company and w.line1 is not null and w.postal is not null
        and lower(l.address_line1) = w.line1 and upper(l.postal_code) = w.postal
  )
  select coalesce(jsonb_agg(x order by x ->> 'name'), '[]'::jsonb)
  from (
    select jsonb_build_object('id', c.id, 'name', c.name, 'status', c.status,
        'reasons', jsonb_agg(distinct m.reason)) as x
    from matches m
    join public.customers c on c.id = m.customer_id
    where except_customer is null or c.id <> except_customer
    group by c.id, c.name, c.status
    order by c.name
    limit 5
  ) d;
$$;

revoke all on function private.tags_ok(text[]) from public;
revoke all on function private.my_membership(uuid) from public;
revoke all on function private.record_scope(uuid) from public;
revoke all on function private.sees_customer(uuid, uuid) from public;
revoke all on function private.customer_assignees(uuid, uuid) from public;
grant execute on function private.tags_ok(text[]) to authenticated;
grant execute on function private.my_membership(uuid) to authenticated;
grant execute on function private.record_scope(uuid) to authenticated;
grant execute on function private.sees_customer(uuid, uuid) to authenticated;
grant execute on function private.customer_assignees(uuid, uuid) to authenticated;

revoke all on function public.create_customer(uuid, jsonb, uuid) from public, anon;
revoke all on function public.customer_detail(uuid, uuid) from public, anon;
revoke all on function public.search_customers(uuid, text, public.customer_kind,
  public.record_status, text, int, int) from public, anon;
revoke all on function public.customer_duplicates(uuid, text, text, text, text, uuid)
  from public, anon;
grant execute on function public.create_customer(uuid, jsonb, uuid) to authenticated;
grant execute on function public.customer_detail(uuid, uuid) to authenticated;
grant execute on function public.search_customers(uuid, text, public.customer_kind,
  public.record_status, text, int, int) to authenticated;
grant execute on function public.customer_duplicates(uuid, text, text, text, text, uuid)
  to authenticated;
