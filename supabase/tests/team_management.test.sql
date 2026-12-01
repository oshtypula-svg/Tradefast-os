-- Managing the team: roles, status, record scope and per-person permissions.
begin;
\ir helpers.psql
select plan(28);

select pg_temp.make_user('2a000000-0000-0000-0000-0000000000a1', 'olga@example.test');    -- owner
select pg_temp.make_user('2b000000-0000-0000-0000-0000000000b1', 'gary@example.test');    -- general manager
select pg_temp.make_user('2c000000-0000-0000-0000-0000000000c1', 'otto@example.test');    -- office manager
select pg_temp.make_user('2d000000-0000-0000-0000-0000000000d1', 'tina@example.test');    -- technician
select pg_temp.make_user('2e000000-0000-0000-0000-0000000000e1', 'sam@example.test');     -- subcontractor
select pg_temp.make_user('2f000000-0000-0000-0000-0000000000f1', 'rival@example.test');   -- other company

select pg_temp.act_as('2a000000-0000-0000-0000-0000000000a1');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('2f000000-0000-0000-0000-0000000000f1');
select public.create_company('South Heat', 'UTC', array['commercial']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '2b000000-0000-0000-0000-0000000000b1', 'general_manager'),
  (:'north', '2c000000-0000-0000-0000-0000000000c1', 'office_manager'),
  (:'north', '2d000000-0000-0000-0000-0000000000d1', 'technician'),
  (:'north', '2e000000-0000-0000-0000-0000000000e1', 'subcontractor');
create temp table m as
  select u.email, cm.id, cm.company_id
  from public.company_memberships cm join auth.users u on u.id = cm.user_id;
grant select on m to authenticated;

-- Roles.
select pg_temp.act_as('2b000000-0000-0000-0000-0000000000b1');
select lives_ok($$select public.change_member_role((select id from m where email = 'tina@example.test'), 'dispatcher')$$,
  'a general manager can change a technician to dispatcher');
select is((select role::text from public.company_memberships where id = (select id from m where email = 'tina@example.test')),
  'dispatcher', 'the role changes');
select throws_ok($$select public.change_member_role((select id from m where email = 'gary@example.test'), 'technician')$$,
  '42501', null, 'nobody changes their own role');
select throws_ok($$select public.change_member_role((select id from m where email = 'olga@example.test'), 'technician')$$,
  '42501', null, 'only owners change owners');
select throws_ok($$select public.change_member_role((select id from m where email = 'tina@example.test'), 'owner')$$,
  '42501', null, 'only owners make owners');
select throws_ok($$select public.change_member_role((select id from m where email = 'rival@example.test'), 'technician')$$,
  'P0002', null, 'nobody changes people in another company');
select pg_temp.reset_role();

select pg_temp.act_as('2c000000-0000-0000-0000-0000000000c1');
select throws_ok($$select public.change_member_role((select id from m where email = 'tina@example.test'), 'technician')$$,
  'P0002', null, 'an office manager can''t manage the team');
select is(public.member_access((select id from m where email = 'tina@example.test')), null,
  'or see a person''s access');
select pg_temp.reset_role();

select pg_temp.act_as('2a000000-0000-0000-0000-0000000000a1');
select throws_ok($$select public.change_member_role((select id from m where email = 'tina@example.test'), 'technician')$$,
  'P0002', null, 'owners manage the team only after two-step sign-in');
select pg_temp.reset_role();

-- Per-person permissions.
select pg_temp.act_as('2b000000-0000-0000-0000-0000000000b1');
select lives_ok($$select public.set_member_override((select id from m where email = 'tina@example.test'), 'invoices.view', 'grant')$$,
  'a general manager can grant a permission they have');
select lives_ok($$select public.set_member_override((select id from m where email = 'tina@example.test'), 'jobs.view', 'deny')$$,
  'and deny one');
select throws_ok($$select public.set_member_override((select id from m where email = 'tina@example.test'), 'roles.manage', 'grant')$$,
  '42501', null, 'but not grant one they lack');
select throws_ok($$select public.set_member_override((select id from m where email = 'tina@example.test'), 'nope.nope', 'grant')$$,
  '22023', null, 'unknown permissions are refused');
select is(public.member_access((select id from m where email = 'tina@example.test')) -> 'overrides',
  '[{"effect": "grant", "permission": "invoices.view"}, {"effect": "deny", "permission": "jobs.view"}]'::jsonb,
  'the member screen shows the overrides');
select pg_temp.reset_role();

select pg_temp.act_as('2d000000-0000-0000-0000-0000000000d1');
select ok(private.can((select company_id from m where email = 'tina@example.test'), 'invoices.view'),
  'a grant applies');
select ok(not private.can((select company_id from m where email = 'tina@example.test'), 'jobs.view'),
  'a deny applies');
select pg_temp.reset_role();

select pg_temp.act_as('2b000000-0000-0000-0000-0000000000b1');
select public.set_member_override((select id from m where email = 'tina@example.test'), 'jobs.view', null);
select is(jsonb_array_length(public.member_access((select id from m where email = 'tina@example.test')) -> 'overrides'),
  1, 'clearing an override goes back to the role');
select lives_ok($$select public.set_member_scope((select id from m where email = 'tina@example.test'), 'assigned')$$,
  'record scope can be narrowed for one person');
select is(public.member_access((select id from m where email = 'tina@example.test')) ->> 'recordScope',
  'assigned', 'and shows on the member screen');

-- Status and seats: owner, GM, office manager and Tina use 4 of 5 paid seats.
select lives_ok($$select public.set_member_status((select id from m where email = 'tina@example.test'), 'suspended')$$,
  'a general manager can suspend someone');
select pg_temp.reset_role();
select pg_temp.act_as('2d000000-0000-0000-0000-0000000000d1');
select ok(not private.can((select company_id from m where email = 'tina@example.test'), 'invoices.view'),
  'suspended people lose every permission at once');
select pg_temp.reset_role();

insert into public.company_memberships (company_id, user_id, role)
  select :'north', id, 'installer' from (values ('3a000000-0000-0000-0000-0000000000a1'::uuid),
    ('3b000000-0000-0000-0000-0000000000b1'::uuid)) v(id)
  cross join lateral (select pg_temp.make_user(v.id, v.id::text || '@example.test')) x;
select pg_temp.act_as('2b000000-0000-0000-0000-0000000000b1');
select throws_ok($$select public.set_member_status((select id from m where email = 'tina@example.test'), 'active')$$,
  'PT402', null, 'reactivating someone needs a free seat');
select throws_ok($$select public.change_member_role((select id from m where email = 'sam@example.test'), 'technician')$$,
  'PT402', null, 'so does moving a subcontractor to a paid role');
select lives_ok($$select public.change_member_role((select id from m where email = 'tina@example.test'), 'subcontractor')$$,
  'suspended people can still be given another role');
select lives_ok($$select public.set_member_status((select id from m where email = 'tina@example.test'), 'active')$$,
  'subcontractors come back without a seat');
select lives_ok($$select public.set_member_status((select id from m where email = 'tina@example.test'), 'removed')$$,
  'a general manager can remove someone');
select is(public.member_access((select id from m where email = 'tina@example.test')) -> 'overrides', '[]'::jsonb,
  'removal clears their per-person permissions');
select throws_ok($$select public.set_member_status((select id from m where email = 'tina@example.test'), 'active')$$,
  '22023', null, 'removed people come back only through a new invite');
select pg_temp.reset_role();

select * from finish();
rollback;
