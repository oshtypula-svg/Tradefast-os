-- Rolls back 20261201071000_mfa_recovery_codes.sql. Stored recovery codes are
-- deleted; people keep their authenticator apps and can make new codes once
-- the migration is applied again.

drop function if exists public.use_recovery_code(text);
drop function if exists public.recovery_codes_left();
drop function if exists public.create_recovery_codes();
drop function if exists private.recovery_code_hash(uuid, text);
drop table if exists private.mfa_recovery_codes;
