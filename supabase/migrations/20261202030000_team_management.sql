-- Phase 03 step 4: managing the team.
--
-- People with team.manage change a person's role, record scope and
-- per-person permissions, and suspend, reactivate or remove them. Rules:
-- - Nobody changes their own role, status or permissions.
-- - Only owners change or remove owners, or make someone an owner.
-- - Nobody gives a role or permission they don't have themselves.
-- - Reactivating someone, or moving a subcontractor to a paid role, needs a
--   free seat.
-- Removing someone ends their access to this company on their next request
-- on every device (every check reads the membership). Their records and the
-- audit trail stay. Their other companies are not affected.

-- The person behind a membership, for the checks below.
create function private.managed_membership(target_membership uuid)
returns public.company_memberships
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.company_memberships;
begin
  select * into m from public.company_memberships where id = target_membership;
  if not found or not private.can(m.company_id, 'team.manage') then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;
  if m.user_id = (select auth.uid()) then
    raise exception 'You can''t change your own role or access' using errcode = '42501';
  end if;
  -- Owners can only be managed by owners; others only within the caller's own permissions.
  if not private.can_grant_role(m.company_id, m.role, m.custom_role_id) then
    raise exception 'You can''t change someone with more access than you' using errcode = '42501';
  end if;
  return m;
end;
$$;

create function private.require_seat(target_company uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.seats_used(target_company) >=
     coalesce((select seat_limit from public.company_plans where company_id = target_company), 0) then
    raise exception 'seat_limit' using errcode = 'PT402', detail = 'Every seat on the plan is in use';
  end if;
end;
$$;

-- Changes a person's role (and optional custom role, which must be made from it).
create function public.change_member_role(
  target_membership uuid,
  new_role public.company_role,
  new_custom_role uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.company_memberships := private.managed_membership(target_membership);
begin
  if m.status = 'removed' then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;
  if not private.can_grant_role(m.company_id, new_role, new_custom_role) then
    raise exception 'You can''t give a role with permissions you don''t have' using errcode = '42501';
  end if;
  if new_custom_role is not null and not exists (
    select 1 from public.custom_roles
    where id = new_custom_role and company_id = m.company_id and based_on = new_role
  ) then
    raise exception 'That custom role doesn''t fit this role' using errcode = '22023';
  end if;
  if m.status = 'active' and m.role = 'subcontractor' and new_role <> 'subcontractor' then
    perform private.require_seat(m.company_id);
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(m.company_id::text, 1));
  update public.company_memberships
     set role = new_role, custom_role_id = new_custom_role
   where id = m.id;
end;
$$;

-- Suspends, reactivates or removes a person.
create function public.set_member_status(target_membership uuid, new_status public.membership_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.company_memberships := private.managed_membership(target_membership);
begin
  if m.status = new_status then
    return;
  end if;
  if m.status = 'removed' then
    raise exception 'Invite a removed person again to bring them back' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(m.company_id::text, 1));
  if new_status = 'active' and m.role <> 'subcontractor' then
    perform private.require_seat(m.company_id);
  end if;
  update public.company_memberships set status = new_status where id = m.id;
  -- Per-person grants don't survive removal; a new invite starts clean.
  if new_status = 'removed' then
    delete from public.membership_overrides where membership_id = m.id;
  end if;
end;
$$;

-- Which records a person sees: null uses their role's scope.
create function public.set_member_scope(target_membership uuid, new_scope public.record_scope)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.company_memberships := private.managed_membership(target_membership);
begin
  if m.status = 'removed' then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;
  update public.company_memberships set record_scope = new_scope where id = m.id;
end;
$$;

-- Grants or denies one permission for one person; null effect goes back to the role.
create function public.set_member_override(
  target_membership uuid,
  target_permission text,
  new_effect public.override_effect
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.company_memberships := private.managed_membership(target_membership);
begin
  if m.status = 'removed' then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.permissions where key = target_permission) then
    raise exception 'Unknown permission' using errcode = '22023';
  end if;
  if new_effect = 'grant' and not private.can(m.company_id, target_permission) then
    raise exception 'You can''t give a permission you don''t have' using errcode = '42501';
  end if;
  if new_effect is null then
    delete from public.membership_overrides
     where membership_id = m.id and permission = target_permission;
  else
    insert into public.membership_overrides (membership_id, company_id, permission, effect)
    values (m.id, m.company_id, target_permission, new_effect)
    on conflict (membership_id, permission) do update set effect = excluded.effect;
  end if;
end;
$$;

-- One person's access, for the member screen: their role, scope, overrides
-- and the permissions they end up with.
create function public.member_access(target_membership uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'membershipId', m.id,
    'role', m.role,
    'customRoleId', r.id,
    'customRoleName', r.name,
    'status', m.status,
    'recordScope', m.record_scope,
    'roleRecordScope', coalesce(r.record_scope, t.record_scope),
    'overrides', coalesce((
      select jsonb_agg(jsonb_build_object('permission', o.permission, 'effect', o.effect)
        order by o.permission)
      from public.membership_overrides o where o.membership_id = m.id), '[]'::jsonb),
    'permissions', to_jsonb(private.permission_set(m.company_id, m.user_id))
  )
  from public.company_memberships m
  join public.role_templates t on t.role = m.role
  left join public.custom_roles r on r.id = m.custom_role_id
  where m.id = target_membership
    and private.can(m.company_id, 'team.manage');
$$;

revoke all on function private.managed_membership(uuid) from public;
revoke all on function private.require_seat(uuid) from public;
revoke all on function public.change_member_role(uuid, public.company_role, uuid) from public, anon;
revoke all on function public.set_member_status(uuid, public.membership_status) from public, anon;
revoke all on function public.set_member_scope(uuid, public.record_scope) from public, anon;
revoke all on function public.set_member_override(uuid, text, public.override_effect) from public, anon;
revoke all on function public.member_access(uuid) from public, anon;
grant execute on function private.managed_membership(uuid) to authenticated;
grant execute on function private.require_seat(uuid) to authenticated;
grant execute on function public.change_member_role(uuid, public.company_role, uuid) to authenticated;
grant execute on function public.set_member_status(uuid, public.membership_status) to authenticated;
grant execute on function public.set_member_scope(uuid, public.record_scope) to authenticated;
grant execute on function public.set_member_override(uuid, text, public.override_effect) to authenticated;
grant execute on function public.member_access(uuid) to authenticated;
