-- Phase 03 security pass: an owner of one company can't see or change any
-- Phase 03 data of another company, through tables or functions.
begin;
\ir helpers.psql
select plan(38);

select pg_temp.make_user('9a000000-0000-0000-0000-0000000000a1', 'nora@example.test');  -- North owner
select pg_temp.make_user('9b000000-0000-0000-0000-0000000000b1', 'tom@example.test');   -- North technician
select pg_temp.make_user('9c000000-0000-0000-0000-0000000000c1', 'sol@example.test');   -- South owner

select pg_temp.act_as('9a000000-0000-0000-0000-0000000000a1', 'aal2');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('9c000000-0000-0000-0000-0000000000c1', 'aal2');
select public.create_company('South Heat', 'UTC', array['commercial']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '9b000000-0000-0000-0000-0000000000b1', 'technician');

-- North fills in everything Phase 03 adds.
select pg_temp.act_as('9a000000-0000-0000-0000-0000000000a1', 'aal2');
select public.save_custom_role(:'north', null, 'Lead tech', 'technician',
  array['jobs.view', 'jobs.edit'], 'assigned') as lead \gset
select (public.create_invite(:'north', 'new@example.test', 'technician')) ->> 'id' as invite \gset
select public.set_onboarding_step(:'north', 'services', 'done');
select public.set_interface_mode(:'north', 'advanced');
select (public.start_import_run(:'north', 'team_invites', 'north.csv', 1,
  'b0000000-0000-4000-8000-000000000001')) ->> 'id' as run \gset
update public.companies set default_tax_rate_bp = 825, currency = 'CAD' where id = :'north';
select pg_temp.reset_role();
select id as tom from public.company_memberships
  where user_id = '9b000000-0000-0000-0000-0000000000b1' \gset
select pg_temp.act_as('9a000000-0000-0000-0000-0000000000a1', 'aal2');
select public.set_member_override(:'tom', 'customers.edit', 'grant');
select pg_temp.reset_role();

create temp table ids as select :'north'::uuid as north, :'lead'::uuid as lead,
  :'invite'::uuid as invite, :'run'::uuid as run, :'tom'::uuid as tom;
grant select on ids to authenticated;

-- South's owner, with every permission in South, looks at North.
select pg_temp.act_as('9c000000-0000-0000-0000-0000000000c1', 'aal2');

select is((select count(*)::int from public.custom_roles where company_id = (select north from ids)), 0,
  'custom roles stay in their company');
select is((select count(*)::int from public.custom_role_permissions where custom_role_id = (select lead from ids)), 0,
  'and their permissions');
select is((select count(*)::int from public.membership_overrides), 0, 'per-person permissions too');
select is((select count(*)::int from public.company_plans where company_id = (select north from ids)), 0,
  'plans and seats');
select is((select count(*)::int from public.company_invites where company_id = (select north from ids)), 0,
  'invites');
select is((select count(*)::int from public.company_onboarding where company_id = (select north from ids)), 0,
  'setup progress');
select is((select count(*)::int from public.import_runs where company_id = (select north from ids)), 0,
  'import history');
select is((select count(*)::int from public.company_memberships where company_id = (select north from ids)), 0,
  'and memberships with their interface modes');
select is((select count(*)::int from public.companies where id = (select north from ids)), 0,
  'and the company with its business settings');

select is(public.my_permissions((select north from ids)), null, 'no permissions in another company');
select is(public.company_seats((select north from ids)), null, 'no seat counts');
select is((select count(*)::int from public.team_members((select north from ids))), 0, 'no team list');
select is(public.company_roles((select north from ids)), '[]'::jsonb, 'no role list');
select is(public.member_access((select tom from ids)), null, 'no member details');
select throws_ok($$select public.company_imports((select north from ids))$$, '42501', null, 'no import list');
select is(public.import_run((select north from ids), (select run from ids)), null, 'no import run');
select throws_ok($$select public.my_interface_mode((select north from ids))$$, '42501', null,
  'no interface mode');

select throws_ok($$select public.create_invite((select north from ids), 'x@example.test', 'technician')$$,
  '42501', null, 'can''t invite into another company');
select throws_ok($$select public.resend_invite((select invite from ids))$$, null, null,
  'or resend its invites');
select throws_ok($$select public.cancel_invite((select invite from ids))$$, null, null,
  'or cancel them');
select throws_ok($$select public.change_member_role((select tom from ids), 'dispatcher')$$, null, null,
  'can''t change its people''s roles');
select throws_ok($$select public.set_member_status((select tom from ids), 'suspended')$$, null, null,
  'or suspend them');
select throws_ok($$select public.set_member_scope((select tom from ids), 'all')$$, null, null,
  'or change their scope');
select throws_ok($$select public.set_member_override((select tom from ids), 'jobs.view', 'deny')$$, null, null,
  'or their permissions');
select throws_ok($$select public.save_custom_role((select north from ids), (select lead from ids), 'Mine',
  'technician', array['jobs.view'], 'assigned')$$, '42501', null, 'can''t change its roles');
select throws_ok($$select public.delete_custom_role((select north from ids), (select lead from ids))$$,
  '42501', null, 'or delete them');
select throws_ok($$select public.set_onboarding_step((select north from ids), 'team', 'done')$$,
  '42501', null, 'can''t change its setup');
select throws_ok($$select public.set_interface_mode((select north from ids), 'simple')$$,
  '42501', null, 'or set a mode there');
select throws_ok($$select public.start_import_run((select north from ids), 'team_invites', 'x.csv', 1,
  'b0000000-0000-4000-8000-000000000002')$$, '42501', null, 'can''t import into it');
select throws_ok($$select public.finish_import_run((select run from ids), 1, 0, '[]')$$,
  'P0002', null, 'or finish its imports');
update public.companies set default_tax_rate_bp = 0, currency = 'USD' where id = (select north from ids);
select throws_ok($$update public.custom_roles set name = 'Hijacked' where id = (select lead from ids)$$,
  '42501', null, 'roles can''t be edited directly');
select throws_ok($$delete from public.company_invites where id = (select invite from ids)$$,
  '42501', null, 'nor invites deleted');
select pg_temp.reset_role();

-- Nothing changed in North.
select is((select default_tax_rate_bp::text || currency from public.companies where id = :'north'),
  '825CAD', 'North''s business settings are untouched');
select is((select name from public.custom_roles where id = :'lead'), 'Lead tech', 'its role too');
select is((select status::text from public.company_invites where id = :'invite'), 'pending',
  'its invite too');
select is((select role::text || status::text from public.company_memberships where id = :'tom'),
  'technicianactive', 'and its people');
select is((select interface_mode::text from public.company_memberships
  where company_id = :'north' and user_id = '9a000000-0000-0000-0000-0000000000a1'), 'advanced',
  'and the owner''s mode');
select is((select status::text from public.import_runs where id = :'run'), 'running',
  'and its import run');

select * from finish();
rollback;
