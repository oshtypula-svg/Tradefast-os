-- Rolls back 20261202030000_team_management.sql. Changes already made to
-- roles, statuses and overrides stay.
drop function if exists public.member_access(uuid);
drop function if exists public.set_member_override(uuid, text, public.override_effect);
drop function if exists public.set_member_scope(uuid, public.record_scope);
drop function if exists public.set_member_status(uuid, public.membership_status);
drop function if exists public.change_member_role(uuid, public.company_role, uuid);
drop function if exists private.require_seat(uuid);
drop function if exists private.managed_membership(uuid);
