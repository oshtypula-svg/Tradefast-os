-- Rolls back 20261202010000_permissions.sql. Custom roles and per-person
-- overrides are lost (their audit rows stay). Policies go back to the
-- Phase 02 role lists.

drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies
  for update to authenticated
  using (
    private.has_role(id, array['general_manager']::public.company_role[])
    or (private.has_role(id, array['owner']::public.company_role[]) and private.is_aal2())
  )
  with check (
    private.has_role(id, array['general_manager']::public.company_role[])
    or (private.has_role(id, array['owner']::public.company_role[]) and private.is_aal2())
  );

drop policy if exists company_memberships_select on public.company_memberships;
create policy company_memberships_select on public.company_memberships
  for select to authenticated
  using (private.is_member(company_id));


drop trigger if exists company_memberships_clear_owner_overrides on public.company_memberships;
drop trigger if exists company_memberships_check_role on public.company_memberships;
drop function if exists private.clear_owner_overrides();
drop function if exists private.check_membership_role();

drop table if exists public.membership_overrides;
drop function if exists private.check_override();

alter table public.company_memberships
  drop constraint if exists company_memberships_custom_role_fkey,
  drop column if exists custom_role_id,
  drop column if exists record_scope,
  drop constraint if exists company_memberships_id_company_key;

drop table if exists public.custom_role_permissions;
drop table if exists public.custom_roles;
drop function if exists private.check_custom_role_change();
drop table if exists public.role_template_permissions;
drop table if exists public.role_templates;
drop table if exists public.permissions;

drop function if exists public.my_permissions(uuid);
drop function if exists private.can(uuid, text);
drop function if exists private.permission_set(uuid, uuid);
drop function if exists private.role_needs_two_step(public.company_role);

drop type if exists public.override_effect;
drop type if exists public.record_scope;
drop type if exists public.permission_kind;
