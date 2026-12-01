-- Phase 03 step 5: companies make their own roles.
--
-- A custom role starts from a built-in role (never owner) and sets its own
-- permissions, record scope and money limits. People given it keep the
-- built-in role, so two-step sign-in and seats follow them. Rules:
-- - Only people with roles.manage (owners by default) make, change or delete
--   custom roles, and only with permissions they have themselves.
-- - Changing a role changes everyone who has it, on their next request.
-- - Deleting a role moves its people back to the built-in role it was made
--   from; open invites for it fall back the same way.

alter table public.custom_roles add column created_by uuid references auth.users (id) on delete set null;
alter table public.custom_roles add column request_key uuid;
alter table public.custom_roles
  add constraint custom_roles_request_key_unique unique (company_id, created_by, request_key);

-- Makes or changes a custom role. Pass the same request key when retrying a
-- create; it returns the same role. Returns the role's id.
create function public.save_custom_role(
  target_company uuid,
  target_role uuid,
  role_name text,
  base public.company_role,
  role_permissions text[],
  scope public.record_scope,
  spend_limit bigint default null,
  refund_limit bigint default null,
  discount_limit int default null,
  request_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  role_id uuid := target_role;
  unknown text;
  missing text;
begin
  if not private.can(target_company, 'roles.manage') then
    raise exception 'You can''t make or change roles' using errcode = '42501';
  end if;
  if base = 'owner' then
    raise exception 'Custom roles can''t be made from the owner role' using errcode = '22023';
  end if;
  select p into unknown from unnest(role_permissions) p
   where not exists (select 1 from public.permissions where key = p) limit 1;
  if unknown is not null then
    raise exception 'Unknown permission' using errcode = '22023';
  end if;
  select p into missing from unnest(role_permissions) p
   where not private.can(target_company, p) limit 1;
  if missing is not null then
    raise exception 'You can''t give a permission you don''t have' using errcode = '42501';
  end if;

  if role_id is null then
    if request_key is not null then
      select id into role_id from public.custom_roles
       where company_id = target_company and created_by = caller
         and custom_roles.request_key = save_custom_role.request_key;
      if found then
        return role_id;
      end if;
    end if;
    begin
      insert into public.custom_roles (company_id, name, based_on, record_scope,
        spend_limit_minor, refund_limit_minor, discount_limit_bp, created_by, request_key)
      values (target_company, btrim(role_name), base, scope,
        spend_limit, refund_limit, discount_limit, caller, save_custom_role.request_key)
      returning id into role_id;
    exception when unique_violation then
      raise exception 'role_name_taken' using errcode = '23505';
    end;
  else
    begin
      update public.custom_roles
         set name = btrim(role_name), based_on = base, record_scope = scope,
             spend_limit_minor = spend_limit, refund_limit_minor = refund_limit,
             discount_limit_bp = discount_limit
       where id = role_id and company_id = target_company;
    exception when unique_violation then
      raise exception 'role_name_taken' using errcode = '23505';
    end;
    if not found then
      raise exception 'role_not_found' using errcode = 'P0002';
    end if;
    -- Open invites made for the old built-in role fall back to it.
    update public.company_invites set custom_role_id = null
     where custom_role_id = role_id and role <> base and status = 'pending';
  end if;

  delete from public.custom_role_permissions
   where custom_role_id = role_id
     and permission <> all (role_permissions);
  insert into public.custom_role_permissions (custom_role_id, company_id, permission)
  select role_id, target_company, p from unnest(role_permissions) p
  on conflict (custom_role_id, permission) do nothing;
  return role_id;
end;
$$;

-- Deletes a custom role. Its people keep their built-in role.
create function public.delete_custom_role(target_company uuid, target_role uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can(target_company, 'roles.manage') then
    raise exception 'You can''t make or change roles' using errcode = '42501';
  end if;
  delete from public.custom_roles where id = target_role and company_id = target_company;
  if not found then
    raise exception 'role_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- The company's custom roles with their permissions and how many people
-- have each. Anyone who can see the team can see them (to pick one when
-- inviting or changing someone).
create function public.company_roles(target_company uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'name', r.name,
      'basedOn', r.based_on,
      'recordScope', r.record_scope,
      'limits', jsonb_build_object(
        'spendMinor', r.spend_limit_minor,
        'refundMinor', r.refund_limit_minor,
        'discountBp', r.discount_limit_bp),
      'permissions', coalesce((
        select jsonb_agg(p.permission order by p.permission)
        from public.custom_role_permissions p where p.custom_role_id = r.id), '[]'::jsonb),
      'memberCount', (
        select count(*) from public.company_memberships m
        where m.custom_role_id = r.id and m.status <> 'removed')
    ) order by lower(r.name)), '[]'::jsonb)
  from public.custom_roles r
  where r.company_id = target_company
    and private.can(target_company, 'team.view');
$$;

revoke all on function public.save_custom_role(uuid, uuid, text, public.company_role, text[],
  public.record_scope, bigint, bigint, int, uuid) from public, anon;
revoke all on function public.delete_custom_role(uuid, uuid) from public, anon;
revoke all on function public.company_roles(uuid) from public, anon;
grant execute on function public.save_custom_role(uuid, uuid, text, public.company_role, text[],
  public.record_scope, bigint, bigint, int, uuid) to authenticated;
grant execute on function public.delete_custom_role(uuid, uuid) to authenticated;
grant execute on function public.company_roles(uuid) to authenticated;
