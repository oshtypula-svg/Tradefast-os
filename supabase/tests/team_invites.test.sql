-- Team invitations and seats.
begin;
\ir helpers.psql
select plan(30);

select pg_temp.make_user('1a000000-0000-0000-0000-0000000000a1', 'quinn@example.test');   -- owner
select pg_temp.make_user('1b000000-0000-0000-0000-0000000000b1', 'mara@example.test');    -- office manager
select pg_temp.make_user('1c000000-0000-0000-0000-0000000000c1', 'teo@example.test');     -- invited tech
select pg_temp.make_user('1d000000-0000-0000-0000-0000000000d1', 'other@example.test');   -- someone else
select pg_temp.make_user('1e000000-0000-0000-0000-0000000000e1', 'tess@example.test');    -- technician

select pg_temp.act_as('1a000000-0000-0000-0000-0000000000a1');
select public.create_company('North Air', 'UTC', array['commercial']::public.hvac_category[]) as north \gset
select pg_temp.reset_role();
select pg_temp.act_as('1d000000-0000-0000-0000-0000000000d1');
select public.create_company('South Heat', 'UTC', array['commercial']::public.hvac_category[]) as south \gset
select pg_temp.reset_role();
create temp table ids as select :'north'::uuid as north, :'south'::uuid as south;
create temp table tokens (name text primary key, id uuid, token text);
grant select on ids to authenticated, anon;
grant all on tokens to authenticated, anon;
insert into public.company_memberships (company_id, user_id, role) values
  (:'north', '1b000000-0000-0000-0000-0000000000b1', 'office_manager'),
  (:'north', '1e000000-0000-0000-0000-0000000000e1', 'technician');

select is((select plan || ':' || seat_limit from public.company_plans where company_id = :'north'),
  'trial:5', 'new companies start on a 5-seat trial');

-- Inviting.
select pg_temp.act_as('1b000000-0000-0000-0000-0000000000b1');
insert into tokens select 'teo', (r ->> 'id')::uuid, r ->> 'token'
  from (select public.create_invite((select north from ids), ' Teo@Example.test ', 'technician',
    null, 'aaaaaaaa-0000-0000-0000-000000000001') r) x;
select is((select char_length(token) from tokens where name = 'teo'), 43, 'the token is 256 random bits');
select is((select email from public.company_invites), 'teo@example.test', 'emails are stored lower case');
select throws_ok($$select token_hash from public.company_invites$$, '42501', null,
  'the token hash can''t be read');
select is((public.create_invite((select north from ids), 'teo@example.test', 'technician', null,
  'aaaaaaaa-0000-0000-0000-000000000001') ->> 'id')::uuid, (select id from tokens where name = 'teo'),
  'a retry with the same key returns the same invite');
update tokens set token = (select public.resend_invite(id) ->> 'token' from tokens where name = 'teo')
  where name = 'teo';
select throws_ok($$select public.create_invite((select north from ids), 'teo@example.test', 'technician')$$,
  '23505', null, 'one open invite per email');
select throws_ok($$select public.create_invite((select north from ids), 'tess@example.test', 'dispatcher')$$,
  '23505', null, 'people already on the team can''t be invited');
select throws_ok($$select public.create_invite((select north from ids), 'gm@example.test', 'general_manager')$$,
  '42501', null, 'an office manager can''t invite a general manager');
select throws_ok($$select public.create_invite((select north from ids), 'boss@example.test', 'owner')$$,
  '42501', null, 'or an owner');
select throws_ok($$select public.create_invite((select north from ids), 'acct@example.test', 'accountant')$$,
  '42501', null, 'or an accountant, whose money permissions they lack');
select throws_ok($$select public.create_invite((select south from ids), 'x@example.test', 'technician')$$,
  '42501', null, 'nobody can invite to another company');
select is((select count(*)::int from public.company_invites), 1, 'they see their company''s invites');
select pg_temp.reset_role();

select pg_temp.act_as('1e000000-0000-0000-0000-0000000000e1');
select throws_ok($$select public.create_invite((select north from ids), 'y@example.test', 'technician')$$,
  '42501', null, 'technicians can''t invite');
select is((select count(*)::int from public.company_invites), 0, 'or see invites');
select pg_temp.reset_role();

-- Seats: owner, office manager, technician and Teo's invite use 4 of 5.
select pg_temp.act_as('1a000000-0000-0000-0000-0000000000a1', 'aal2');
select is((public.company_seats((select north from ids)) ->> 'used')::int, 4, 'pending invites use a seat');
select lives_ok($$select public.create_invite((select north from ids), 'fifth@example.test', 'installer')$$,
  'the fifth seat can be filled');
select throws_ok($$select public.create_invite((select north from ids), 'sixth@example.test', 'installer')$$,
  'PT402', null, 'a sixth paid seat is refused');
select lives_ok($$select public.create_invite((select north from ids), 'sub@example.test', 'subcontractor')$$,
  'subcontractors are free');
select lives_ok($$select public.create_invite((select north from ids), 'gm@example.test', 'subcontractor')$$,
  'free seats stay open when paid seats are full');
select public.cancel_invite(id) from public.company_invites where email = 'fifth@example.test';
select is((public.company_seats((select north from ids)) ->> 'used')::int, 4, 'a cancelled invite frees its seat');
select pg_temp.reset_role();

-- Opening the link.
select pg_temp.act_as_anon();
select is(public.invite_preview((select token from tokens where name = 'teo')) ->> 'companyName', 'North Air',
  'anyone with the link sees which company it is for');
select is(public.invite_preview('not-a-real-token'), null, 'a wrong token shows nothing');
select pg_temp.reset_role();

-- Accepting.
select pg_temp.act_as('1d000000-0000-0000-0000-0000000000d1');
select throws_ok($$select public.accept_invite((select token from tokens where name = 'teo'))$$,
  '42501', null, 'only the invited email can accept');
select pg_temp.reset_role();
select pg_temp.act_as('1c000000-0000-0000-0000-0000000000c1');
select is(public.accept_invite((select token from tokens where name = 'teo')), (select north from ids),
  'the invited person joins');
select is(public.accept_invite((select token from tokens where name = 'teo')), (select north from ids),
  'accepting again is harmless');
select is((select role::text from public.company_memberships
  where company_id = (select north from ids) and user_id = '1c000000-0000-0000-0000-0000000000c1'),
  'technician', 'with the invited role');
select is(private.can((select north from ids), 'jobs.edit'), true, 'and its permissions');
select pg_temp.reset_role();

-- Expired and cancelled links.
select pg_temp.act_as('1a000000-0000-0000-0000-0000000000a1', 'aal2');
insert into tokens select 'late', (r ->> 'id')::uuid, r ->> 'token'
  from (select public.create_invite((select north from ids), 'other@example.test', 'subcontractor') r) x;
select pg_temp.reset_role();
update public.company_invites set expires_at = now() - interval '1 minute'
  where id = (select id from tokens where name = 'late');
select pg_temp.act_as('1d000000-0000-0000-0000-0000000000d1');
select throws_ok($$select public.accept_invite((select token from tokens where name = 'late'))$$,
  '22023', null, 'an expired invite can''t be accepted');
select pg_temp.reset_role();

select ok((select count(*) from audit.events where target_table = 'company_invites'
  and company_id = :'north') >= 5, 'invites are audited');
select is((select count(*)::int from audit.events where target_table = 'company_invites'
  and changes::text like '%token_hash%'), 0, 'without the token hash');

select * from finish();
rollback;
