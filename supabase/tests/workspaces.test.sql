-- Interface modes: each person sets only their own.
begin;
\ir helpers.psql
select plan(10);

select pg_temp.make_user('6a000000-0000-0000-0000-0000000000a1', 'ora@example.test');   -- owner
select pg_temp.make_user('6b000000-0000-0000-0000-0000000000b1', 'ted@example.test');   -- technician
select pg_temp.make_user('6c000000-0000-0000-0000-0000000000c1', 'out@example.test');   -- other company

select pg_temp.act_as('6a000000-0000-0000-0000-0000000000a1');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('6c000000-0000-0000-0000-0000000000c1');
select public.create_company('South Air', 'UTC', array['residential_service']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '6b000000-0000-0000-0000-0000000000b1', 'technician');
create temp table ids as select :'north'::uuid as north, :'south'::uuid as south;
grant select on ids to authenticated;

select pg_temp.act_as('6b000000-0000-0000-0000-0000000000b1');
select is(public.my_interface_mode((select north from ids)), null,
  'nobody has chosen a mode at first');
select lives_ok($$select public.set_interface_mode((select north from ids), 'advanced')$$,
  'a technician picks their own mode');
select is(public.my_interface_mode((select north from ids))::text, 'advanced', 'and it is kept');
select lives_ok($$select public.set_interface_mode((select north from ids), 'advanced')$$,
  'setting it again is safe');
select throws_ok($$select public.set_interface_mode((select south from ids), 'simple')$$,
  '42501', null, 'not in a company they don''t work in');
select throws_ok($$select public.my_interface_mode((select south from ids))$$,
  '42501', null, 'or read it there');
select throws_ok($$update public.company_memberships set interface_mode = 'simple'$$,
  '42501', null, 'the table can''t be changed directly');
select public.set_interface_mode((select north from ids), null);
select is(public.my_interface_mode((select north from ids)), null, 'they can go back to the default');
select pg_temp.reset_role();

select is((select interface_mode::text from public.company_memberships
  where user_id = '6a000000-0000-0000-0000-0000000000a1'), null,
  'the owner''s mode is untouched');

select pg_temp.reset_role();
select is((select count(*)::int from audit.events
  where company_id = :'north' and target_table = 'company_memberships'
    and action = 'company_memberships.update' and changes ? 'interface_mode'), 2, 'mode changes are audited');

select * from finish();
rollback;
