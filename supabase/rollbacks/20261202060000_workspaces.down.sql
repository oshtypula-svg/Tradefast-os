-- Rolls back 20261202060000_workspaces.sql. People's chosen interface modes
-- are lost (everyone goes back to their role's default); audit rows stay.
drop function if exists public.set_interface_mode(uuid, public.interface_mode);
drop function if exists public.my_interface_mode(uuid);
alter table public.company_memberships drop column if exists interface_mode;
drop type if exists public.interface_mode;
