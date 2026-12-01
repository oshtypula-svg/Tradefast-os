-- Rolls back 20261201090000_sign_in_audit.sql. Turn the two Auth hooks off in
-- supabase/config.jsonc first, or Auth will fail to call them. Audit rows
-- already written stay (the audit log is append-only).

drop trigger if exists sessions_audit_aal on auth.sessions;
drop trigger if exists sessions_audit_insert on auth.sessions;
drop function if exists private.audit_session();
drop function if exists private.hook_mfa_verification_attempt(jsonb);
drop function if exists private.hook_password_verification_attempt(jsonb);
revoke usage on schema private from supabase_auth_admin;
