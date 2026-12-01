-- Sign-ins, two-step sign-ins and failed attempts are written to the audit log.
begin;
\ir helpers.psql
select plan(9);

select pg_temp.make_user('d4000000-0000-0000-0000-0000000000d4', 'jordan@example.test');

-- A sign-in (a new session) is recorded with its level and browser.
insert into auth.sessions (id, user_id, created_at, updated_at, aal, user_agent)
values ('e5000000-0000-0000-0000-0000000000e5', 'd4000000-0000-0000-0000-0000000000d4',
  now(), now(), 'aal1', 'Mozilla/5.0 (Macintosh) Safari/605');
select is((select count(*)::int from audit.events where action = 'session.created'
  and target_id = 'e5000000-0000-0000-0000-0000000000e5'), 1, 'a sign-in is audited');
select is((select changes ->> 'user_agent' from audit.events where action = 'session.created'
  and target_id = 'e5000000-0000-0000-0000-0000000000e5'), 'Mozilla/5.0 (Macintosh) Safari/605',
  'with the browser');

-- Refreshing a session is not an event; passing two-step sign-in is.
update auth.sessions set updated_at = now() + interval '1 minute'
where id = 'e5000000-0000-0000-0000-0000000000e5';
select is((select count(*)::int from audit.events
  where target_id = 'e5000000-0000-0000-0000-0000000000e5'), 1, 'a token refresh is not audited');
update auth.sessions set aal = 'aal2' where id = 'e5000000-0000-0000-0000-0000000000e5';
select is((select count(*)::int from audit.events where action = 'session.two_step_passed'
  and target_id = 'e5000000-0000-0000-0000-0000000000e5'), 1, 'passing two-step sign-in is audited');

-- The Auth hooks record failures and never block.
select is(private.hook_password_verification_attempt(
  '{"user_id":"d4000000-0000-0000-0000-0000000000d4","valid":false}'::jsonb) ->> 'decision',
  'continue', 'the password hook never blocks');
select is((select count(*)::int from audit.events where action = 'sign_in.failed'
  and actor_user_id = 'd4000000-0000-0000-0000-0000000000d4'), 1, 'a wrong password is audited');
select private.hook_password_verification_attempt(
  '{"user_id":"d4000000-0000-0000-0000-0000000000d4","valid":true}'::jsonb);
select is((select count(*)::int from audit.events where action = 'sign_in.failed'
  and actor_user_id = 'd4000000-0000-0000-0000-0000000000d4'), 1, 'a right password adds nothing');
select private.hook_mfa_verification_attempt(
  '{"user_id":"d4000000-0000-0000-0000-0000000000d4","factor_id":"f6000000-0000-0000-0000-0000000000f6","valid":false}'::jsonb);
select is((select count(*)::int from audit.events where action = 'two_step.failed'
  and actor_user_id = 'd4000000-0000-0000-0000-0000000000d4'), 1, 'a wrong app code is audited');

-- People cannot call the hooks themselves to write fake entries.
select pg_temp.act_as('d4000000-0000-0000-0000-0000000000d4');
select throws_ok($$select private.hook_password_verification_attempt('{}'::jsonb)$$, '42501', null,
  'signed-in people cannot call the hooks');
select pg_temp.reset_role();

select * from finish();
rollback;
