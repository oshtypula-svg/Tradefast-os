-- Setting up a company: address, owner membership and safe retries.
begin;
\ir helpers.psql
select plan(12);

select pg_temp.make_user('d0000000-0000-0000-0000-00000000000d', 'dana@example.test');
select pg_temp.make_user('e0000000-0000-0000-0000-00000000000e', 'eli@example.test');

select pg_temp.act_as('d0000000-0000-0000-0000-00000000000d');

create temp table made (label text, id uuid) on commit drop;
grant all on made to authenticated;

insert into made select 'first', public.create_company(
  company_name => 'Delta Comfort', company_time_zone => 'America/Denver',
  company_categories => array['residential_service', 'installation']::public.hvac_category[],
  company_request_key => '11111111-1111-1111-1111-111111111111',
  company_address_line1 => ' 12 Main St ', company_address_line2 => '',
  company_city => 'Boulder', company_region => 'CO', company_postal_code => '80302',
  company_country_code => 'us');

select is((select address_line1 from public.companies where id = (select id from made where label = 'first')),
  '12 Main St', 'the address is saved, trimmed');
select is((select address_line2 from public.companies where id = (select id from made where label = 'first')),
  null, 'a blank address line is saved as empty');
select is((select country_code from public.companies where id = (select id from made where label = 'first')),
  'US', 'the country code is saved in capitals');
select is((select role::text from public.company_memberships
  where company_id = (select id from made where label = 'first')), 'owner',
  'the creator becomes the owner');

-- A retry with the same key returns the same company and makes nothing new.
insert into made select 'retry', public.create_company(
  company_name => 'Delta Comfort', company_time_zone => 'America/Denver',
  company_categories => array['residential_service']::public.hvac_category[],
  company_request_key => '11111111-1111-1111-1111-111111111111');
select is((select id from made where label = 'retry'), (select id from made where label = 'first'),
  'a retried request returns the company it already made');
select is((select count(*)::int from public.companies), 1, 'and does not make a second company');

-- A new key makes a new company; the person now belongs to two.
insert into made select 'second', public.create_company('Delta North', 'America/Denver',
  array['commercial']::public.hvac_category[], '22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.company_memberships), 2,
  'one person can own several companies');

select throws_ok($$select public.create_company('Bad country', 'UTC',
  array['commercial']::public.hvac_category[], null, null, null, null, null, null, 'USA')$$,
  '23514', null, 'a country code must be two letters');
select throws_ok($$select * from private.company_requests$$, '42501', null,
  'request keys cannot be read by signed-in people');
select pg_temp.reset_role();

-- Another person using the same key gets their own company, not Dana's.
select pg_temp.act_as('e0000000-0000-0000-0000-00000000000e');
insert into made select 'eli', public.create_company('Echo Air', 'UTC',
  array['commercial']::public.hvac_category[], '11111111-1111-1111-1111-111111111111');
select isnt((select id from made where label = 'eli'), (select id from made where label = 'first'),
  'the same key from another person makes a separate company');
select is((select count(*)::int from public.companies), 1, 'and they see only their own company');
select pg_temp.reset_role();

select pg_temp.act_as_anon();
select throws_ok($$select public.create_company('Anon', 'UTC',
  array['commercial']::public.hvac_category[], '33333333-3333-3333-3333-333333333333')$$,
  '42501', null, 'signed-out visitors cannot create companies');
select pg_temp.reset_role();

select * from finish();
rollback;
