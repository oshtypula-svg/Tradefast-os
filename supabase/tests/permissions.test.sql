-- Permissions: role templates, custom roles, per-person overrides and the
-- one check (private.can) every policy uses.
begin;
\ir helpers.psql
select plan(32);

-- North Air: Olive owns it; one person for each other role.
select pg_temp.make_user('0a000000-0000-0000-0000-0000000000a0', 'olive@example.test');
select pg_temp.make_user('0b000000-0000-0000-0000-0000000000b0', 'gale@example.test');
select pg_temp.make_user('0c000000-0000-0000-0000-0000000000c0', 'tate@example.test');
select pg_temp.make_user('0d000000-0000-0000-0000-0000000000d0', 'ash@example.test');
select pg_temp.make_user('0e000000-0000-0000-0000-0000000000e0', 'sam@example.test');
select pg_temp.make_user('0f000000-0000-0000-0000-0000000000f0', 'remy@example.test');

select pg_temp.act_as('0a000000-0000-0000-0000-0000000000a0');
select public.create_company('North Air', 'America/Chicago',
  array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('0f000000-0000-0000-0000-0000000000f0');
select public.create_company('South Heat', 'America/New_York',
  array['installation']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
create temp table ids as select :'north'::uuid as north, :'south'::uuid as south;
grant select on ids to authenticated;

insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '0b000000-0000-0000-0000-0000000000b0', 'general_manager'),
  (:'north', '0c000000-0000-0000-0000-0000000000c0', 'technician'),
  (:'north', '0d000000-0000-0000-0000-0000000000d0', 'accountant'),
  (:'north', '0e000000-0000-0000-0000-0000000000e0', 'subcontractor');

-- The catalog.
select ok((select count(*) from public.permissions) > 40, 'the catalog is loaded');
select is((select count(*)::int from public.role_templates), 11, 'every built-in role has a template');
select is((select count(*)::int from public.role_template_permissions where role = 'owner'), 0,
  'owners are not listed: they have every permission');

-- Every role gets exactly its template (checked for one member per role).
select is((
  select count(*)::int from public.company_memberships m
  where m.company_id = :'north' and m.role <> 'owner'
    and private.permission_set(m.company_id, m.user_id) is distinct from (
      select array_agg(t.permission order by p.sort_order)
      from public.role_template_permissions t join public.permissions p on p.key = t.permission
      where t.role = m.role)
), 0, 'each person gets their role''s template');
select is(cardinality(private.permission_set(:'north', '0a000000-0000-0000-0000-0000000000a0')),
  (select count(*)::int from public.permissions), 'the owner gets every permission');

-- Owners and accountants need two-step sign-in.
select pg_temp.act_as('0a000000-0000-0000-0000-0000000000a0');
select is(private.can((select north from ids), 'company.edit'), false,
  'an owner without two-step sign-in can do nothing');
select is((public.my_permissions((select north from ids)) -> 'permissions'), '[]'::jsonb,
  'and is told so');
select pg_temp.act_as('0a000000-0000-0000-0000-0000000000a0', 'aal2');
select is(private.can((select north from ids), 'roles.manage'), true,
  'after two-step sign-in the owner can do everything');
select is(private.can((select south from ids), 'team.view'), false,
  'but nothing in a company they are not in');

select pg_temp.act_as('0d000000-0000-0000-0000-0000000000d0', 'aal2');
select is(private.can((select north from ids), 'money.finances'), true, 'accountants see finances');
select is(private.can((select north from ids), 'team.manage'), false,
  'accountants can''t change the team');

-- Field roles.
select pg_temp.act_as('0c000000-0000-0000-0000-0000000000c0');
select is(private.can((select north from ids), 'jobs.edit'), true, 'technicians update jobs');
select is(private.can((select north from ids), 'money.costs'), false, 'technicians don''t see costs');
select is(public.my_permissions((select north from ids)) ->> 'recordScope', 'assigned',
  'technicians see only assigned records');
select is((select count(*)::int from public.company_memberships), 1,
  'technicians see only their own membership');

select pg_temp.act_as('0e000000-0000-0000-0000-0000000000e0');
select is(private.can((select north from ids), 'team.view'), false,
  'subcontractors can''t see the team');
select is(private.can((select north from ids), 'customers.view'), true,
  'subcontractors see customers on their jobs');

select pg_temp.act_as('0b000000-0000-0000-0000-0000000000b0');
select is(private.can((select north from ids), 'roles.manage'), false,
  'general managers don''t make roles by default');
select is((select count(*)::int from public.company_memberships), 5,
  'general managers see the whole team');
select lives_ok($$update public.companies set city = 'Fargo' where id = (select north from ids)$$,
  'general managers edit the company');
select pg_temp.reset_role();

-- Overrides: a deny wins; a grant adds.
insert into public.membership_overrides (membership_id, company_id, permission, effect)
select id, company_id, 'company.edit', 'deny' from public.company_memberships
where user_id = '0b000000-0000-0000-0000-0000000000b0';
insert into public.membership_overrides (membership_id, company_id, permission, effect)
select id, company_id, 'money.costs', 'grant' from public.company_memberships
where user_id = '0c000000-0000-0000-0000-0000000000c0';

select pg_temp.act_as('0b000000-0000-0000-0000-0000000000b0');
update public.companies set city = 'Minot' where id = (select north from ids);
select pg_temp.reset_role();
select is((select city from public.companies where id = :'north'), 'Fargo',
  'a denied permission is refused by the database');
select pg_temp.act_as('0c000000-0000-0000-0000-0000000000c0');
select is(private.can((select north from ids), 'money.costs'), true, 'a granted permission works');
select is((select count(*)::int from public.membership_overrides), 1,
  'people see their own overrides only');
select pg_temp.reset_role();

select throws_ok($$insert into public.membership_overrides (membership_id, company_id, permission, effect)
  select id, company_id, 'team.view', 'deny' from public.company_memberships
  where user_id = '0a000000-0000-0000-0000-0000000000a0'$$, '23514', null, 'owners can''t be limited');
select throws_ok(format($$insert into public.membership_overrides (membership_id, company_id, permission, effect)
  select id, %L, 'team.view', 'grant' from public.company_memberships
  where user_id = '0c000000-0000-0000-0000-0000000000c0'$$, :'south'), '23503', null,
  'an override can''t point at another company');

-- Custom roles.
insert into public.custom_roles (id, company_id, name, based_on, record_scope)
values ('1c000000-0000-0000-0000-0000000000c1', :'north', 'Ride-along tech', 'technician', 'assigned');
insert into public.custom_role_permissions (custom_role_id, company_id, permission)
values ('1c000000-0000-0000-0000-0000000000c1', :'north', 'jobs.view');
update public.company_memberships set custom_role_id = '1c000000-0000-0000-0000-0000000000c1'
where user_id = '0c000000-0000-0000-0000-0000000000c0';

select pg_temp.act_as('0c000000-0000-0000-0000-0000000000c0');
select is(private.can((select north from ids), 'jobs.edit'), false,
  'a custom role replaces the built-in template');
select is(public.my_permissions((select north from ids)) ->> 'customRoleName', 'Ride-along tech',
  'and is named in the person''s permissions');
select pg_temp.reset_role();

select throws_ok($$update public.company_memberships set custom_role_id = '1c000000-0000-0000-0000-0000000000c1'
  where user_id = '0e000000-0000-0000-0000-0000000000e0'$$, '23514', null,
  'a custom role fits only the built-in role it was made from');
select throws_ok($$update public.custom_roles set based_on = 'installer'
  where id = '1c000000-0000-0000-0000-0000000000c1'$$, '23514', null,
  'a role in use can''t move to another built-in role');

select pg_temp.act_as('0f000000-0000-0000-0000-0000000000f0', 'aal2');
select is((select count(*)::int from public.custom_roles), 0, 'other companies don''t see the role');
select pg_temp.reset_role();

-- A signed-out session can't do anything.
select pg_temp.act_as('0b000000-0000-0000-0000-0000000000b0') as gale_session \gset
select pg_temp.reset_role();
delete from auth.sessions where id = :'gale_session';
select pg_temp.act_as('0b000000-0000-0000-0000-0000000000b0');
select pg_temp.reset_role();
select is((select count(*)::int from audit.events where company_id = :'north'
  and target_table in ('membership_overrides', 'custom_roles', 'custom_role_permissions')), 4,
  'role and override changes are audited');
select set_config('request.jwt.claims', jsonb_build_object('sub', '0b000000-0000-0000-0000-0000000000b0',
  'role', 'authenticated', 'session_id', :'gale_session')::text, true);
set local role authenticated;
select is(private.can((select north from ids), 'team.view'), false, 'a signed-out session can do nothing');
select pg_temp.reset_role();

select * from finish();
rollback;
