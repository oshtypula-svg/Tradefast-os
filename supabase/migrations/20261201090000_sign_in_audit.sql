-- Phase 02 step 9: sign-ins in the audit log.
--
-- The security baseline asks for sign-ins and failed sign-ins in the audit
-- log, next to company and membership changes (already audited by triggers).
-- 1. Every new session (any sign-in method) and every session that passes
--    two-step sign-in is recorded, from auth.sessions.
-- 2. Wrong passwords and wrong app codes are recorded through Supabase Auth
--    hooks (configured in supabase/config.jsonc). The hooks only record; they
--    never block a sign-in.

create function private.audit_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into audit.events (actor_user_id, action, target_table, target_id, changes)
    values (
      new.user_id,
      'session.created',
      'auth.sessions',
      new.id,
      jsonb_build_object('aal', coalesce(new.aal::text, 'aal1'), 'user_agent', left(new.user_agent, 300))
    );
  elsif new.aal::text = 'aal2' then
    insert into audit.events (actor_user_id, action, target_table, target_id)
    values (new.user_id, 'session.two_step_passed', 'auth.sessions', new.id);
  end if;
  return new;
end;
$$;

create trigger sessions_audit_insert
  after insert on auth.sessions
  for each row execute function private.audit_session();

create trigger sessions_audit_aal
  after update of aal on auth.sessions
  for each row
  when (old.aal is distinct from new.aal)
  execute function private.audit_session();

-- Supabase Auth calls this after checking a password. A wrong password for a
-- known account is recorded; the decision is always to carry on, so Auth's
-- own error and rate limits apply as before.
create function private.hook_password_verification_attempt(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((event ->> 'valid')::boolean, true) = false then
    insert into audit.events (actor_user_id, action, target_table, target_id)
    values (
      (event ->> 'user_id')::uuid,
      'sign_in.failed',
      'auth.users',
      (event ->> 'user_id')::uuid
    );
  end if;
  return jsonb_build_object('decision', 'continue');
end;
$$;

-- The same for a wrong authenticator app code.
create function private.hook_mfa_verification_attempt(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((event ->> 'valid')::boolean, true) = false then
    insert into audit.events (actor_user_id, action, target_table, target_id, changes)
    values (
      (event ->> 'user_id')::uuid,
      'two_step.failed',
      'auth.users',
      (event ->> 'user_id')::uuid,
      jsonb_build_object('factor_id', event ->> 'factor_id')
    );
  end if;
  return jsonb_build_object('decision', 'continue');
end;
$$;

revoke all on function private.audit_session() from public;
revoke all on function private.hook_password_verification_attempt(jsonb) from public, anon, authenticated;
revoke all on function private.hook_mfa_verification_attempt(jsonb) from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.hook_password_verification_attempt(jsonb) to supabase_auth_admin;
grant execute on function private.hook_mfa_verification_attempt(jsonb) to supabase_auth_admin;
