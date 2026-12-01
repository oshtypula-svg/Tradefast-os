-- Onboarding progress, service area and settings.
begin;
\ir helpers.psql
select plan(12);

select pg_temp.make_user('5a000000-0000-0000-0000-0000000000a1', 'ona@example.test');   -- owner
select pg_temp.make_user('5b000000-0000-0000-0000-0000000000b1', 'tim@example.test');   -- technician
select pg_temp.make_user('5c000000-0000-0000-0000-0000000000c1', 'gil@example.test');   -- general manager

select pg_temp.act_as('5a000000-0000-0000-0000-0000000000a1');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '5b000000-0000-0000-0000-0000000000b1', 'technician'),
  (:'north', '5c000000-0000-0000-0000-0000000000c1', 'general_manager');
create temp table ids as select :'north'::uuid as north;
grant select on ids to authenticated;

select is((select step::text || ':' || status::text from public.company_onboarding where company_id = :'north'),
  'company:done', 'making a company finishes the first step');

select pg_temp.act_as('5c000000-0000-0000-0000-0000000000c1');
select lives_ok($$select public.set_onboarding_step((select north from ids), 'services', 'done')$$,
  'a general manager marks a step done');
select lives_ok($$select public.set_onboarding_step((select north from ids), 'services', 'done')$$,
  'again, safely');
select lives_ok($$select public.set_onboarding_step((select north from ids), 'import', 'skipped')$$,
  'and skips one');
select throws_ok($$select public.set_onboarding_step((select north from ids), 'company', null)$$,
  '22023', null, 'the company step can''t be undone');
select is((select count(*)::int from public.company_onboarding), 3, 'they see the progress');
select public.set_onboarding_step((select north from ids), 'import', null);
select is((select count(*)::int from public.company_onboarding), 2, 'a skipped step can go back on the list');

update public.companies set service_radius_miles = 40, service_postal_codes = array['78701', 'K1A 0B1'],
  phone = '+1 512 555 0100', units = 'metric' where id = (select north from ids);
select is((select service_radius_miles from public.companies), 40, 'they set the service area and settings');
select throws_ok($$update public.companies set service_postal_codes = array['<script>']
  where id = (select north from ids)$$, '23514', null, 'postal codes are checked');
select throws_ok($$update public.companies set service_radius_miles = 9000
  where id = (select north from ids)$$, '23514', null, 'the radius is limited');
select pg_temp.reset_role();

select pg_temp.act_as('5b000000-0000-0000-0000-0000000000b1');
select throws_ok($$select public.set_onboarding_step((select north from ids), 'team', 'done')$$,
  '42501', null, 'technicians can''t change the setup');
select is((select count(*)::int from public.company_onboarding), 0, 'or see it');
select pg_temp.reset_role();

select * from finish();
rollback;
