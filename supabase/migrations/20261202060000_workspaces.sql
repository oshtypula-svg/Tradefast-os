-- Phase 03 step 7: interface modes (decision 0018).
--
-- Each person picks Simple, Professional or Advanced for each company they
-- work in. Null means "use my role's default" (Simple for field roles,
-- Professional for everyone else; worked out in @tradefast/permissions).
-- The mode only changes what the apps show: permissions still decide what a
-- person can do, and nothing here grants access.

create type public.interface_mode as enum ('simple', 'professional', 'advanced');

alter table public.company_memberships add column interface_mode public.interface_mode;

comment on column public.company_memberships.interface_mode is
  'The person''s own interface mode in this company; null uses their role''s default.';

-- The caller's mode in a company (null when they haven't chosen). Anyone
-- active in the company may read their own.
create function public.my_interface_mode(target_company uuid)
returns public.interface_mode
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  found_mode public.interface_mode;
begin
  select m.interface_mode into found_mode
  from public.company_memberships m
  where m.company_id = target_company
    and m.user_id = (select auth.uid())
    and m.status = 'active';
  if not found then
    raise exception 'You don''t work in that company' using errcode = '42501';
  end if;
  return found_mode;
end;
$$;

-- Sets the caller's own mode (null goes back to the role's default). Only
-- ever the caller's own membership; the change is audited by the membership
-- audit trigger.
create function public.set_interface_mode(target_company uuid, new_mode public.interface_mode)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.company_memberships m
  set interface_mode = new_mode
  where m.company_id = target_company
    and m.user_id = (select auth.uid())
    and m.status = 'active'
    and m.interface_mode is distinct from new_mode;
  if not found and not exists (
    select 1 from public.company_memberships m
    where m.company_id = target_company
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  ) then
    raise exception 'You don''t work in that company' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.my_interface_mode(uuid) from public, anon;
grant execute on function public.my_interface_mode(uuid) to authenticated;
revoke all on function public.set_interface_mode(uuid, public.interface_mode) from public, anon;
grant execute on function public.set_interface_mode(uuid, public.interface_mode) to authenticated;
