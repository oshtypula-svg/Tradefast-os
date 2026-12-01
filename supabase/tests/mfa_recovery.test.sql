-- Recovery codes for two-step sign-in.
begin;
\ir helpers.psql
select plan(14);

select pg_temp.make_user('a1000000-0000-0000-0000-0000000000a1', 'harper@example.test');
select pg_temp.make_user('b2000000-0000-0000-0000-0000000000b2', 'indigo@example.test');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('c3000000-0000-0000-0000-0000000000c3', 'a1000000-0000-0000-0000-0000000000a1',
  'Phone', 'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP');

create temp table codes (code text) on commit drop;
grant all on codes to authenticated;

-- Making codes needs two-step sign-in.
select pg_temp.act_as('a1000000-0000-0000-0000-0000000000a1');
select throws_ok($$select public.create_recovery_codes()$$, '42501', null,
  'codes can''t be made without two-step sign-in');
select pg_temp.reset_role();

select pg_temp.act_as('a1000000-0000-0000-0000-0000000000a1', 'aal2');
insert into codes select public.create_recovery_codes();
select is((select count(distinct code)::int from codes), 10, 'ten different codes are made');
select ok((select bool_and(code ~ '^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$') from codes),
  'codes are 10 easy-to-read characters');
select is(public.recovery_codes_left(), 10, 'and all ten are unused');
select throws_ok($$select * from private.mfa_recovery_codes$$, '42501', null,
  'stored codes can''t be read');
select pg_temp.reset_role();
select is((select count(*)::int from private.mfa_recovery_codes
  where code_hash in (select code from codes)), 0, 'codes are stored only as hashes');

-- Indigo can't use Harper's code.
select pg_temp.act_as('b2000000-0000-0000-0000-0000000000b2');
select is(public.use_recovery_code((select min(code) from codes)), false,
  'a code works only for its own account');
select pg_temp.reset_role();

-- Harper lost the phone: password sign-in (aal1), then a recovery code.
select pg_temp.act_as('a1000000-0000-0000-0000-0000000000a1');
select is(public.use_recovery_code('WRONG-CODE0'), false, 'a wrong code is refused');
select is(public.use_recovery_code(lower(replace((select min(code) from codes), '-', ''))), true,
  'a right code works, in any case and without the dash');
select is(public.use_recovery_code((select min(code) from codes)), false, 'each code works once');
select is(public.recovery_codes_left(), 9, 'nine codes are left');
select pg_temp.reset_role();
select is((select count(*)::int from auth.mfa_factors
  where user_id = 'a1000000-0000-0000-0000-0000000000a1'), 0,
  'using a code removes the authenticator apps');
select is((select count(*)::int from audit.events
  where actor_user_id = 'a1000000-0000-0000-0000-0000000000a1'
    and action in ('mfa.recovery_codes_created', 'mfa.recovery_code_used', 'mfa.recovery_code_failed')), 4,
  'making, using and failing codes are audited');

-- Five wrong tries in 15 minutes lock recovery for a while.
select pg_temp.act_as('a1000000-0000-0000-0000-0000000000a1');
select public.use_recovery_code('WRONG-' || n) from generate_series(1, 3) n;
select throws_ok($$select public.use_recovery_code('WRONG-AGAIN')$$, 'PT429', null,
  'too many wrong codes are refused for a while');
select pg_temp.reset_role();

select * from finish();
rollback;
