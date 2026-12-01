-- Two fictional companies. Nobody in one may see or change the other.
begin;
\ir helpers.psql
select plan(27);

select pg_temp.make_user('a0000000-0000-0000-0000-00000000000a', 'avery@example.test');
select pg_temp.make_user('b0000000-0000-0000-0000-00000000000b', 'blake@example.test');
select pg_temp.make_user('c0000000-0000-0000-0000-00000000000c', 'casey@example.test');

-- Every public table has row-level security on.
select is(
  (select count(*)::int from pg_tables
    where schemaname in ('public', 'audit') and not rowsecurity),
  0, 'row-level security is enabled on every public and audit table');

-- Profiles are created automatically.
select is((select count(*)::int from public.profiles
  where id in ('a0000000-0000-0000-0000-00000000000a', 'b0000000-0000-0000-0000-00000000000b')),
  2, 'a profile is created for each new account');

-- Avery creates North Air, Blake creates South Heat.
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
select public.create_company('North Air', 'America/Chicago',
  array['residential_service', 'commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('b0000000-0000-0000-0000-00000000000b');
select public.create_company('South Heat', 'America/New_York',
  array['installation', 'new_construction_remodel']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
create temp table ids as select :'north'::uuid as north, :'south'::uuid as south;
grant select on ids to authenticated;

-- Avery's view.
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
select results_eq('select name from public.companies', array['North Air'],
  'Avery sees only North Air');
select is((select role::text from public.company_memberships), 'owner',
  'Avery is the owner of North Air');
select is((select count(*)::int from public.company_memberships
  where company_id = (select south from ids)), 0, 'Avery sees no South Heat memberships');
select is((select count(*)::int from public.profiles), 1, 'Avery sees only their own profile');

-- Avery cannot change South Heat.
update public.companies set name = 'Taken' where id = (select south from ids);
select pg_temp.reset_role();
select is((select name from public.companies where id = (select south from ids)), 'South Heat',
  'an update to another company changes nothing');

select pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
select throws_ok(
  $$insert into public.company_memberships (company_id, user_id, role)
    select south, 'a0000000-0000-0000-0000-00000000000a', 'owner' from ids$$,
  '42501', null, 'Avery cannot add themselves to South Heat');
select throws_ok(
  $$insert into public.companies (name, time_zone, categories)
    values ('Direct', 'UTC', array['commercial']::public.hvac_category[])$$,
  '42501', null, 'companies cannot be inserted directly, only through create_company');
select throws_ok($$delete from public.companies$$, '42501', null,
  'companies cannot be deleted by members');
select throws_ok($$update public.companies set created_by = null$$, '42501', null,
  'created_by cannot be changed');
select throws_ok($$update public.company_memberships set role = 'technician'$$, '42501', null,
  'memberships cannot be changed through the Data API yet');
select throws_ok($$select * from public.platform_admins$$, '42501', null,
  'platform admins are hidden from members');
select throws_ok($$select * from audit.events$$, '42501', null,
  'the audit log is hidden from members');

-- Avery, an owner, can edit their own company after two-step sign-in.
select pg_temp.act_as('a0000000-0000-0000-0000-00000000000a', 'aal2');
select lives_ok($$update public.companies set city = 'Duluth'
  where id = (select north from ids)$$, 'the owner can edit the company profile');
select is((select city from public.companies where id = (select north from ids)), 'Duluth',
  'the owner''s edit is saved');
select throws_ok($$select public.create_company('Bad', 'Mars/Olympus',
  array['commercial']::public.hvac_category[])$$, '22023', null, 'unknown time zones are rejected');
select throws_ok($$select public.create_company(' ', 'UTC',
  array['commercial']::public.hvac_category[])$$, '23514', null, 'blank company names are rejected');
select throws_ok($$select public.create_company('Twice', 'UTC',
  array['commercial', 'commercial']::public.hvac_category[])$$, '22023', null,
  'repeated categories are rejected');
select pg_temp.reset_role();

-- Casey belongs to no company and sees nothing.
select pg_temp.act_as('c0000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from public.companies), 0, 'a person with no company sees no companies');
select is((select count(*)::int from public.company_memberships), 0, 'and no memberships');
select pg_temp.reset_role();

-- Signed-out visitors get nothing.
select pg_temp.act_as_anon();
select throws_ok($$select * from public.companies$$, '42501', null, 'signed-out visitors cannot read companies');
select throws_ok($$select public.create_company('Anon', 'UTC',
  array['commercial']::public.hvac_category[])$$, '42501', null, 'signed-out visitors cannot create companies');
select pg_temp.reset_role();

-- Owners cannot disappear, and the audit log is append-only.
select throws_ok($$update public.company_memberships set status = 'removed'
  where company_id = (select north from ids)$$, '23514', null, 'the last owner cannot be removed');
select is((select count(*)::int from audit.events where company_id = (select north from ids)
  and action in ('companies.insert', 'company_memberships.insert', 'companies.update')), 3,
  'creating and editing North Air is audited');
select throws_ok($$delete from audit.events$$, '42501', null, 'audit events cannot be deleted, even by the database owner');
select lives_ok($$delete from public.companies where id = (select south from ids)$$,
  'a whole company can still be deleted by the service (memberships go with it)');

select * from finish();
rollback;
