-- Rolls back 20261202040000_custom_roles.sql. Custom roles already made stay.
drop function if exists public.company_roles(uuid);
drop function if exists public.delete_custom_role(uuid, uuid);
drop function if exists public.save_custom_role(uuid, uuid, text, public.company_role, text[],
  public.record_scope, bigint, bigint, int, uuid);
alter table public.custom_roles drop constraint if exists custom_roles_request_key_unique;
alter table public.custom_roles drop column if exists request_key;
alter table public.custom_roles drop column if exists created_by;
