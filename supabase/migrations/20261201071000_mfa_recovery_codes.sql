-- Phase 02 step 7: recovery codes for two-step sign-in.
--
-- Someone who loses their authenticator app signs in with their password,
-- then enters one of ten single-use recovery codes. Using a code removes the
-- account's authenticator apps, so the person sets up a new one (owners and
-- accountants must do so before they can continue). Codes are stored only as
-- salted SHA-256 hashes, shown once, and limited to 5 wrong tries in 15
-- minutes.

create table private.mfa_recovery_codes (
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  primary key (user_id, code_hash)
);

alter table private.mfa_recovery_codes enable row level security;
revoke all on table private.mfa_recovery_codes from public, anon, authenticated;

comment on table private.mfa_recovery_codes is
  'Hashes of single-use two-step recovery codes. Read and written only by the functions below.';

-- Upper case, letters and digits only, so "abcde-fghij" and "ABCDEFGHIJ" match.
create function private.recovery_code_hash(owner uuid, code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(
    extensions.digest(owner::text || ':' || upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')), 'sha256'),
    'hex'
  );
$$;

-- Replaces the caller's recovery codes with ten new ones and returns them.
-- Needs a live session that passed two-step sign-in.
create function public.create_recovery_codes()
returns setof text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  -- No 0/O, 1/I/L, so codes are easy to read back from paper.
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code text;
begin
  if caller is null or not private.session_active() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not private.is_aal2() then
    raise exception 'Two-step sign-in needed' using errcode = '42501';
  end if;

  delete from private.mfa_recovery_codes where user_id = caller;
  for i in 1..10 loop
    bytes := extensions.gen_random_bytes(10);
    code := '';
    for j in 0..9 loop
      code := code || substr(alphabet, 1 + (get_byte(bytes, j) % length(alphabet)), 1);
    end loop;
    code := substr(code, 1, 5) || '-' || substr(code, 6, 5);
    insert into private.mfa_recovery_codes (user_id, code_hash)
    values (caller, private.recovery_code_hash(caller, code));
    return next code;
  end loop;

  insert into audit.events (actor_user_id, action, target_table, target_id)
  values (caller, 'mfa.recovery_codes_created', 'auth.users', caller);
end;
$$;

-- How many unused recovery codes the caller has.
create function public.recovery_codes_left()
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
  from private.mfa_recovery_codes c
  where c.user_id = (select auth.uid())
    and c.used_at is null
    and private.session_active();
$$;

-- Uses one recovery code. On success the code is spent and the caller's
-- authenticator apps are removed, so a new one can be set up. Returns false
-- for a wrong or used code; raises after 5 wrong tries in 15 minutes.
create function public.use_recovery_code(code text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  spent int;
  removed int;
begin
  if caller is null or not private.session_active() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if (
    select count(*) from audit.events e
    where e.actor_user_id = caller
      and e.action = 'mfa.recovery_code_failed'
      and e.occurred_at > now() - interval '15 minutes'
  ) >= 5 then
    raise exception 'Too many tries' using errcode = 'PT429';
  end if;

  update private.mfa_recovery_codes c
  set used_at = now()
  where c.user_id = caller
    and c.used_at is null
    and c.code_hash = private.recovery_code_hash(caller, coalesce(code, ''));
  get diagnostics spent = row_count;

  if spent = 0 then
    insert into audit.events (actor_user_id, action, target_table, target_id)
    values (caller, 'mfa.recovery_code_failed', 'auth.users', caller);
    return false;
  end if;

  delete from auth.mfa_factors f where f.user_id = caller;
  get diagnostics removed = row_count;
  insert into audit.events (actor_user_id, action, target_table, target_id, changes)
  values (
    caller,
    'mfa.recovery_code_used',
    'auth.users',
    caller,
    jsonb_build_object('factors_removed', removed)
  );
  return true;
end;
$$;

revoke all on function private.recovery_code_hash(uuid, text) from public;
revoke all on function public.create_recovery_codes() from public, anon;
revoke all on function public.recovery_codes_left() from public, anon;
revoke all on function public.use_recovery_code(text) from public, anon;
grant execute on function public.create_recovery_codes() to authenticated;
grant execute on function public.recovery_codes_left() to authenticated;
grant execute on function public.use_recovery_code(text) to authenticated;
