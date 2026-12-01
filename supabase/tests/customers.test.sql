-- Phase 04 step 1: customers, contacts, service locations and record scope.
begin;
\ir helpers.psql
select plan(41);

select pg_temp.make_user('a4000000-0000-0000-0000-0000000000a1', 'olive@example.test');  -- owner
select pg_temp.make_user('a4000000-0000-0000-0000-0000000000a2', 'dina@example.test');   -- dispatcher
select pg_temp.make_user('a4000000-0000-0000-0000-0000000000a3', 'theo@example.test');   -- technician
select pg_temp.make_user('a4000000-0000-0000-0000-0000000000a4', 'ari@example.test');    -- accountant
select pg_temp.make_user('a4000000-0000-0000-0000-0000000000c1', 'cal@example.test');    -- other company

select pg_temp.act_as('a4000000-0000-0000-0000-0000000000a1', 'aal2');
select public.create_company('Olive HVAC', 'UTC', array['commercial']::public.hvac_category[]) as co \gset
select pg_temp.reset_role();
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000c1', 'aal2');
select public.create_company('Cal Cooling', 'UTC', array['commercial']::public.hvac_category[]) as other \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'co', 'a4000000-0000-0000-0000-0000000000a2', 'dispatcher'),
  (:'co', 'a4000000-0000-0000-0000-0000000000a3', 'technician'),
  (:'co', 'a4000000-0000-0000-0000-0000000000a4', 'accountant');
select id as theo from public.company_memberships
  where user_id = 'a4000000-0000-0000-0000-0000000000a3' \gset

-- The dispatcher makes a customer with two contacts and a location.
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000a2');
select public.create_customer(:'co', jsonb_build_object(
  'kind', 'property_manager', 'name', '  Maple Property Group ', 'tags', jsonb_build_array('VIP', 'net 30'),
  'leadSource', 'Referral', 'billingLine1', '1 Main St', 'billingPostalCode', '78701',
  'contacts', jsonb_build_array(
    jsonb_build_object('name', 'Pat Reyes', 'phone', '(512) 555-0101', 'email', 'pat@maple.test'),
    jsonb_build_object('name', 'Sam Ortiz', 'phone', '512-555-0102')),
  'locations', jsonb_build_array(
    jsonb_build_object('name', 'Building A', 'addressLine1', '200 Oak Ave', 'postalCode', '78702',
      'accessNotes', 'Gate 4412'))),
  'c0000000-0000-4000-8000-000000000001') as maple \gset

select is(public.create_customer(:'co', '{"name":"Again"}'::jsonb,
  'c0000000-0000-4000-8000-000000000001'), :'maple'::uuid, 'the same request key returns the same customer');
select is((select name from public.customers where id = :'maple'), 'Maple Property Group', 'names are trimmed');
select is((select count(*)::int from public.customer_contacts where customer_id = :'maple'), 2, 'contacts are made');
select is((select name from public.customer_contacts where customer_id = :'maple' and is_primary),
  'Pat Reyes', 'the first contact is primary');
select is((select phone_digits from public.customer_contacts where name = 'Sam Ortiz'), '5125550102',
  'phones keep their digits for search');
select is((select count(*)::int from public.service_locations where customer_id = :'maple'), 1,
  'locations are made');
select is((select count(*)::int from public.customer_assignments where customer_id = :'maple'), 0,
  'people who see everything are not assigned to what they make');

-- Primary contact moves.
update public.customer_contacts set is_primary = true where name = 'Sam Ortiz';
select is((select name from public.customer_contacts where customer_id = :'maple' and is_primary),
  'Sam Ortiz', 'making a contact primary moves the flag');
select is((select count(*)::int from public.customer_contacts where customer_id = :'maple' and is_primary),
  1, 'one primary contact only');

-- Search and detail.
select is((public.search_customers(:'co', 'maple')) ->> 'total', '1', 'search by name');
select is((public.search_customers(:'co', '555-0102')) ->> 'total', '1', 'search by phone digits');
select is((public.search_customers(:'co', 'oak ave')) ->> 'total', '1', 'search by location address');
select is((public.search_customers(:'co', 'vip')) ->> 'total', '1', 'search by tag');
select is((public.search_customers(:'co', 'nobody')) ->> 'total', '0', 'search misses');
select is((public.customer_detail(:'co', :'maple')) -> 'locations' -> 0 ->> 'accessNotes', 'Gate 4412',
  'detail includes locations');
select is(jsonb_array_length(public.customer_duplicates(:'co', '+1 512 555 0101')), 1,
  'a matching phone is a possible duplicate');
select is(jsonb_array_length(public.customer_duplicates(:'co', null, 'PAT@maple.test')), 1,
  'so is a matching email');
select is(jsonb_array_length(public.customer_duplicates(:'co', null, null, '200 oak ave', '78702')), 1,
  'and a matching address');
select is(jsonb_array_length(public.customer_duplicates(:'co', '+1 512 555 0101', null, null, null, :'maple')),
  0, 'except the customer being edited');

-- Archive and restore.
update public.customers set status = 'archived' where id = :'maple';
select isnt((select archived_at from public.customers where id = :'maple'), null, 'archiving stamps the time');
select is((public.search_customers(:'co', 'maple')) ->> 'total', '0', 'archived customers leave the list');
select is((public.search_customers(:'co', 'maple', null, 'archived')) ->> 'total', '1',
  'and can be listed');
update public.customers set status = 'active' where id = :'maple';
select is((select archived_at from public.customers where id = :'maple'), null, 'restoring clears it');

-- Bad values are refused by the database too.
select throws_ok($$select public.create_customer((select company_id from public.customers limit 1),
  '{"name":" "}'::jsonb, gen_random_uuid())$$, '23514', null, 'a blank name is refused');
select throws_ok($$select public.create_customer((select company_id from public.customers limit 1),
  '{"name":"X","tags":["a","A"]}'::jsonb, gen_random_uuid())$$, '23514', null, 'duplicate tags are refused');
select throws_ok($$update public.customers set company_id = gen_random_uuid()$$, '42501', null,
  'the company can''t be changed');

-- Dispatchers can't delete, but they can assign (their scope is all).
delete from public.customers where id = :'maple';
select is((select count(*)::int from public.customers where id = :'maple'), 1,
  'deleting needs customers.delete');
insert into public.customer_assignments (company_id, customer_id, membership_id)
  values (:'co', :'maple', :'theo');
select pg_temp.reset_role();

-- The technician (assigned scope, view only) sees only what they're assigned.
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000a2');
select public.create_customer(:'co', '{"name":"Unassigned Home"}'::jsonb,
  'c0000000-0000-4000-8000-000000000002') as home \gset
select pg_temp.reset_role();
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000a3');
select is((public.search_customers(:'co')) ->> 'total', '1', 'assigned scope lists only assigned customers');
select is(public.customer_detail(:'co', :'home'), null, 'and can''t open others');
select is((public.customer_detail(:'co', :'maple')) -> 'assignees' -> 0 ->> 'membershipId', :'theo',
  'the assignment shows on the customer');
select throws_ok($$select public.create_customer((select company_id from public.customers limit 1),
  '{"name":"Mine"}'::jsonb, gen_random_uuid())$$, '42501', null, 'view-only people can''t make customers');
update public.customers set name = 'Changed' where id = :'maple';
select is((select name from public.customers where id = :'maple'), 'Maple Property Group',
  'or change them');
select pg_temp.reset_role();

-- With customers.edit granted, an assigned-scope person is assigned to what they make.
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000a1', 'aal2');
select public.set_member_override(:'theo', 'customers.edit', 'grant');
select pg_temp.reset_role();
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000a3');
select public.create_customer(:'co', '{"name":"Theo''s Lead"}'::jsonb,
  'c0000000-0000-4000-8000-000000000003') as mine \gset
select isnt(public.customer_detail(:'co', :'mine'), null, 'they can open the customer they made');
select throws_ok($$insert into public.customer_assignments (company_id, customer_id, membership_id)
  select company_id, id, (select id from public.company_memberships where role = 'dispatcher' limit 1)
  from public.customers limit 1$$, '42501', null, 'assigned-scope people can''t assign others');
select pg_temp.reset_role();

-- The owner can delete, which removes contacts and locations with it.
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000a1', 'aal2');
delete from public.customers where id = :'home';
select is((select count(*)::int from public.customers where id = :'home'), 0, 'owners can delete');
select is((select count(*)::int from audit.events where company_id = :'co'
  and target_table = 'customers' and action = 'customers.delete'), 1, 'deletes are audited');
select is((select count(*)::int from audit.events where company_id = :'co'
  and target_table = 'customer_contacts'), 4, 'contact changes are audited');
select pg_temp.reset_role();

-- Another company sees nothing and changes nothing.
create temp table ids as select :'co'::uuid as co, :'maple'::uuid as maple;
grant select on ids to authenticated;
select pg_temp.act_as('a4000000-0000-0000-0000-0000000000c1', 'aal2');
select is((select count(*)::int from public.customers), 0, 'other companies see no customers');
select is(public.customer_detail(:'co', :'maple'), null, 'or their details');
select throws_ok($$insert into public.customer_contacts (company_id, customer_id, name, request_key)
  select co, maple, 'Intruder', gen_random_uuid() from ids$$, '42501', null, 'or add contacts');
update public.customers set name = 'Taken' where id = (select maple from ids);
select pg_temp.reset_role();
select is((select name from public.customers where id = :'maple'), 'Maple Property Group',
  'or rename them');
select pg_temp.reset_role();

select * from finish();
rollback;
