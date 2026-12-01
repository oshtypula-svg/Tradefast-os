-- Custom roles: making, changing, giving and deleting them.
begin;
\ir helpers.psql
select plan(22);

select pg_temp.make_user('4a000000-0000-0000-0000-0000000000a1', 'opal@example.test');   -- owner
select pg_temp.make_user('4b000000-0000-0000-0000-0000000000b1', 'gwen@example.test');   -- general manager
select pg_temp.make_user('4c000000-0000-0000-0000-0000000000c1', 'tom@example.test');    -- technician
select pg_temp.make_user('4d000000-0000-0000-0000-0000000000d1', 'rex@example.test');    -- other company

select pg_temp.act_as('4a000000-0000-0000-0000-0000000000a1');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('4d000000-0000-0000-0000-0000000000d1');
select public.create_company('South Heat', 'UTC', array['commercial']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '4b000000-0000-0000-0000-0000000000b1', 'general_manager'),
  (:'north', '4c000000-0000-0000-0000-0000000000c1', 'technician');
create temp table ids (name text primary key, id uuid);
insert into ids values ('north', :'north'), ('south', :'south'),
  ('tom', (select id from public.company_memberships where user_id = '4c000000-0000-0000-0000-0000000000c1'));
grant all on ids to authenticated;

-- Making a role.
select pg_temp.act_as('4a000000-0000-0000-0000-0000000000a1');
select throws_ok($$select public.save_custom_role((select id from ids where name = 'north'), null,
  'Lead tech', 'technician', array['jobs.view'], 'assigned')$$,
  '42501', null, 'owners make roles only after two-step sign-in');
select pg_temp.reset_role();

select pg_temp.act_as('4a000000-0000-0000-0000-0000000000a1', 'aal2');
insert into ids select 'lead', public.save_custom_role((select id from ids where name = 'north'), null,
  ' Lead tech ', 'technician', array['jobs.view', 'jobs.edit', 'invoices.view'], 'all',
  50000, null, 500, 'cccccccc-0000-0000-0000-000000000001');
select is((select name from public.custom_roles where id = (select id from ids where name = 'lead')),
  'Lead tech', 'an owner makes a role; the name is trimmed');
select is(public.save_custom_role((select id from ids where name = 'north'), null,
  'Lead tech', 'technician', array['jobs.view'], 'all', null, null, null,
  'cccccccc-0000-0000-0000-000000000001'), (select id from ids where name = 'lead'),
  'a retry with the same key returns the same role');
select throws_ok($$select public.save_custom_role((select id from ids where name = 'north'), null,
  'lead TECH', 'installer', array['jobs.view'], 'all')$$,
  '23505', 'role_name_taken', 'names are unique in a company, ignoring case');
select throws_ok($$select public.save_custom_role((select id from ids where name = 'north'), null,
  'Boss', 'owner', array['jobs.view'], 'all')$$,
  '22023', null, 'roles can''t be made from owner');
select throws_ok($$select public.save_custom_role((select id from ids where name = 'north'), null,
  'Odd', 'technician', array['nope.nope'], 'all')$$,
  '22023', null, 'unknown permissions are refused');
select throws_ok($$select public.save_custom_role((select id from ids where name = 'south'), null,
  'Spy', 'technician', array['jobs.view'], 'all')$$,
  '42501', null, 'nobody makes roles in another company');
select is(jsonb_array_length(public.company_roles((select id from ids where name = 'north'))), 1,
  'the company lists its roles');
select is(public.company_roles((select id from ids where name = 'north')) -> 0 -> 'permissions',
  '["invoices.view", "jobs.edit", "jobs.view"]'::jsonb, 'with their permissions');
select is((public.company_roles((select id from ids where name = 'north')) -> 0 -> 'limits' ->> 'spendMinor')::int,
  50000, 'and money limits');

-- Giving it to someone changes what they can do.
select public.change_member_role((select id from ids where name = 'tom'), 'technician',
  (select id from ids where name = 'lead'));
select pg_temp.reset_role();
select pg_temp.act_as('4c000000-0000-0000-0000-0000000000c1');
select ok(private.can((select id from ids where name = 'north'), 'invoices.view'),
  'people with the role get its permissions');
select ok(not private.can((select id from ids where name = 'north'), 'schedule.view'),
  'and only those');
select is(public.my_permissions((select id from ids where name = 'north')) ->> 'customRoleName',
  'Lead tech', 'they see the role''s name');
select is(public.company_roles((select id from ids where name = 'north')), '[]'::jsonb,
  'people without team.view don''t see the role list');
select pg_temp.reset_role();

-- Changing it changes everyone who has it.
select pg_temp.act_as('4a000000-0000-0000-0000-0000000000a1', 'aal2');
select public.save_custom_role((select id from ids where name = 'north'), (select id from ids where name = 'lead'),
  'Lead tech', 'technician', array['jobs.view', 'schedule.view'], 'all');
select is((public.company_roles((select id from ids where name = 'north')) -> 0 ->> 'memberCount')::int, 1,
  'the list counts people with the role');
select throws_ok($$select public.save_custom_role((select id from ids where name = 'north'),
  (select id from ids where name = 'lead'), 'Lead tech', 'installer', array['jobs.view'], 'all')$$,
  '23514', null, 'a role in use can''t move to another built-in role');
select pg_temp.reset_role();
select pg_temp.act_as('4c000000-0000-0000-0000-0000000000c1');
select ok(private.can((select id from ids where name = 'north'), 'schedule.view')
  and not private.can((select id from ids where name = 'north'), 'invoices.view'),
  'a changed role applies at once');
select pg_temp.reset_role();

-- General managers lack roles.manage by default.
select pg_temp.act_as('4b000000-0000-0000-0000-0000000000b1');
select throws_ok($$select public.delete_custom_role((select id from ids where name = 'north'),
  (select id from ids where name = 'lead'))$$,
  '42501', null, 'general managers can''t delete roles');
select is(jsonb_array_length(public.company_roles((select id from ids where name = 'north'))), 1,
  'but see them, to give them to people');
select pg_temp.reset_role();

-- Deleting.
select pg_temp.act_as('4a000000-0000-0000-0000-0000000000a1', 'aal2');
select lives_ok($$select public.delete_custom_role((select id from ids where name = 'north'),
  (select id from ids where name = 'lead'))$$, 'an owner deletes a role');
select pg_temp.reset_role();
select is((select role::text || ':' || coalesce(custom_role_id::text, 'none')
  from public.company_memberships where id = (select id from ids where name = 'tom')),
  'technician:none', 'its people go back to the built-in role');
select pg_temp.act_as('4c000000-0000-0000-0000-0000000000c1');
select ok(private.can((select id from ids where name = 'north'), 'customers.view'),
  'with its permissions');
select pg_temp.reset_role();

select * from finish();
rollback;
