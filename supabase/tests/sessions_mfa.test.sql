-- Signed-in devices, signing one out, and two-step sign-in for owners.
begin;
\ir helpers.psql
select plan(13);

select pg_temp.make_user('f0000000-0000-0000-0000-00000000000f', 'frankie@example.test');
select pg_temp.make_user('90000000-0000-0000-0000-000000000009', 'gray@example.test');

create temp table t (label text, id uuid) on commit drop;
grant all on t to authenticated;

-- Frankie signs in on a laptop and creates a company.
insert into t select 'laptop', pg_temp.act_as('f0000000-0000-0000-0000-00000000000f');
insert into t select 'company', public.create_company('Foxtrot HVAC', 'UTC',
  array['commercial']::public.hvac_category[]);
select is((select active from public.session_status()), true, 'a signed-in session is active');
select is((select aal from public.session_status()), 'aal1', 'and reports its assurance level');

-- An owner without two-step sign-in cannot change the company profile.
update public.companies set city = 'Fargo';
select pg_temp.reset_role();
select is((select city from public.companies where id = (select id from t where label = 'company')),
  null, 'an owner without two-step sign-in changes nothing');

-- Frankie also signs in on a phone, with two-step sign-in.
insert into t select 'phone', pg_temp.act_as('f0000000-0000-0000-0000-00000000000f', 'aal2');
update public.companies set city = 'Fargo';
select is((select count(*)::int from public.my_sessions()), 2, 'both devices are listed');
select is((select count(*)::int from public.my_sessions() where is_current), 1,
  'exactly one is marked as this device');
select pg_temp.reset_role();
select is((select city from public.companies where id = (select id from t where label = 'company')),
  'Fargo', 'after two-step sign-in the owner can edit');

-- Gray cannot see or sign out Frankie's devices.
select pg_temp.act_as('90000000-0000-0000-0000-000000000009');
select is((select count(*)::int from public.my_sessions()), 1, 'people see only their own devices');
select is(public.revoke_session((select id from t where label = 'laptop')), false,
  'nobody can sign out another person''s device');
select pg_temp.reset_role();

-- From the phone, Frankie signs the laptop out.
select pg_temp.act_as('f0000000-0000-0000-0000-00000000000f', 'aal2');
select is(public.revoke_session((select id from t where label = 'laptop')), true,
  'a person can sign out one of their devices');
select pg_temp.reset_role();
select is((select count(*)::int from audit.events where action = 'session.revoked'
  and target_id = (select id from t where label = 'laptop')), 1, 'and the sign-out is audited');

-- The laptop's access token is still signed and unexpired, but now gets nothing.
select set_config('request.jwt.claims', jsonb_build_object('sub', 'f0000000-0000-0000-0000-00000000000f',
  'role', 'authenticated', 'session_id', (select id from t where label = 'laptop'), 'aal', 'aal1')::text, true);
set local role authenticated;
select is((select count(*)::int from public.companies), 0, 'a signed-out device sees no company data');
select is((select active from public.session_status()), false, 'and is reported as signed out');
select throws_ok($$select public.create_company('Ghost', 'UTC',
  array['commercial']::public.hvac_category[])$$, '42501', null, 'and cannot create companies');
select pg_temp.reset_role();

select * from finish();
rollback;
