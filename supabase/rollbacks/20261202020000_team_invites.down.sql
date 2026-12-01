-- Rolls back 20261202020000_team_invites.sql. Open invites stop working;
-- people who already joined stay members. Audit rows stay.

drop function if exists public.team_members(uuid);
drop function if exists public.company_seats(uuid);
drop function if exists public.accept_invite(text);
drop function if exists public.invite_preview(text);
drop function if exists public.cancel_invite(uuid);
drop function if exists public.resend_invite(uuid);
drop function if exists public.create_invite(uuid, text, public.company_role, uuid, uuid);
drop function if exists private.can_grant_role(uuid, public.company_role, uuid);
drop function if exists private.seats_used(uuid);
drop table if exists public.company_invites;
drop function if exists private.write_invite_audit();
drop function if exists private.new_invite_token();
drop function if exists private.invite_token_hash(text);
drop type if exists public.invite_status;
drop trigger if exists companies_add_plan on public.companies;
drop function if exists private.add_company_plan();
drop table if exists public.company_plans;
