-- Phase 03 step 3: team invitations and seats.
--
-- 1. Every company has a plan with a seat limit (the thin entitlement slice
--    from decision 0005). New companies start on a trial with the
--    Professional plan's 5 seats; subcontractors are free. No billing.
-- 2. People with team.invite invite by email with a role. Each invite has a
--    random token, stored only as a hash, that expires after 7 days and
--    works once, only for the account with the invited email.
-- 3. Nobody can invite someone to a role with permissions they don't have
--    themselves (owners excepted).

-- Plans and seats ----------------------------------------------------------------

create table public.company_plans (
  company_id uuid primary key references public.companies (id) on delete cascade,
  plan text not null default 'trial' check (plan in ('trial', 'solo', 'professional', 'business', 'enterprise')),
  seat_limit int not null default 5 check (seat_limit between 1 and 10000),
  trial_ends_at timestamptz default (now() + interval '14 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.company_plans is
  'Plan and seat limit per company. Billing arrives in Phase 18; until then only the service role changes it.';

insert into public.company_plans (company_id) select id from public.companies;

create function private.add_company_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.company_plans (company_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger companies_add_plan
  after insert on public.companies
  for each row execute function private.add_company_plan();

create trigger company_plans_updated_at
  before update on public.company_plans
  for each row execute function private.set_updated_at();

-- Invitations ----------------------------------------------------------------------

create type public.invite_status as enum ('pending', 'accepted', 'cancelled');

create table public.company_invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and char_length(email) <= 254),
  role public.company_role not null,
  custom_role_id uuid,
  status public.invite_status not null default 'pending',
  token_hash bytea not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  invited_by uuid references auth.users (id) on delete set null,
  request_key uuid,
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  sent_count int not null default 1,
  last_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (custom_role_id, company_id)
    references public.custom_roles (id, company_id) on delete set null (custom_role_id),
  unique (company_id, invited_by, request_key)
);

-- One open invite per email per company.
create unique index company_invites_pending_idx
  on public.company_invites (company_id, email) where status = 'pending';

comment on table public.company_invites is
  'Invitations to join a company. The token is kept only as a SHA-256 hash.';

create trigger company_invites_updated_at
  before update on public.company_invites
  for each row execute function private.set_updated_at();

-- Audit without the token hash.
create function private.write_invite_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  diff jsonb;
begin
  if tg_op = 'INSERT' then
    diff := jsonb_build_object('new', to_jsonb(new) - 'token_hash');
  else
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value)), '{}'::jsonb)
      into diff
      from jsonb_each(to_jsonb(new) - 'token_hash' - 'updated_at') n
      join jsonb_each(to_jsonb(old) - 'token_hash') o using (key)
     where n.value is distinct from o.value;
    if to_jsonb(new) -> 'token_hash' is distinct from to_jsonb(old) -> 'token_hash' then
      diff := diff || '{"token": "replaced"}'::jsonb;
    end if;
  end if;
  insert into audit.events (actor_user_id, company_id, action, target_table, target_id, changes)
  values (auth.uid(), new.company_id, 'company_invites.' || lower(tg_op), 'company_invites', new.id, diff);
  return new;
end;
$$;

create trigger company_invites_audit
  after insert or update on public.company_invites
  for each row execute function private.write_invite_audit();

-- Seats in use: active members and pending invites, except subcontractors.
create function private.seats_used(target_company uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select (
    select count(*) from public.company_memberships
    where company_id = target_company and status = 'active' and role <> 'subcontractor'
  )::int + (
    select count(*) from public.company_invites
    where company_id = target_company and status = 'pending' and expires_at > now()
      and role <> 'subcontractor'
  )::int;
$$;

-- Helpers ----------------------------------------------------------------------------

create function private.invite_token_hash(token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select extensions.digest(token, 'sha256');
$$;

-- 32 random bytes as base64url: 43 characters, 256 bits.
create function private.new_invite_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
$$;

-- True when the caller may give someone this role: owners may give any role;
-- others only roles whose permissions they all have, never owner.
create function private.can_grant_role(target_company uuid, r public.company_role, custom uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(target_company, array['owner']::public.company_role[])
    or (
      r <> 'owner'
      and not exists (
        select permission from public.role_template_permissions where role = r and custom is null
        union all
        select permission from public.custom_role_permissions where custom_role_id = custom
        except
        select unnest(private.permission_set(target_company, (select auth.uid())))
      )
    );
$$;

-- Creating, resending and cancelling ----------------------------------------------------

-- Invites someone. Returns the invite id and its token (shown once, for the
-- link). The same request key returns the same invite with a fresh token.
create function public.create_invite(
  target_company uuid,
  invite_email text,
  invite_role public.company_role,
  invite_custom_role uuid default null,
  invite_request_key uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  clean_email text := lower(btrim(invite_email));
  token text := private.new_invite_token();
  invite_id uuid;
  plan_limit int;
begin
  if not private.can(target_company, 'team.invite') then
    raise exception 'You can''t invite people to this company' using errcode = '42501';
  end if;
  if not private.can_grant_role(target_company, invite_role, invite_custom_role) then
    raise exception 'You can''t give a role with permissions you don''t have' using errcode = '42501';
  end if;
  if invite_custom_role is not null and not exists (
    select 1 from public.custom_roles
    where id = invite_custom_role and company_id = target_company and based_on = invite_role
  ) then
    raise exception 'That custom role doesn''t fit this role' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_company::text, 1));

  if invite_request_key is not null then
    update public.company_invites
       set token_hash = private.invite_token_hash(token)
     where company_id = target_company and invited_by = caller and request_key = invite_request_key
       and status = 'pending'
    returning id into invite_id;
    if found then
      return jsonb_build_object('id', invite_id, 'token', token);
    end if;
  end if;

  if exists (
    select 1 from public.company_memberships m
    join auth.users u on u.id = m.user_id
    where m.company_id = target_company and m.status = 'active' and lower(u.email) = clean_email
  ) then
    raise exception 'already_member' using errcode = '23505', detail = 'That person is already on the team';
  end if;
  if exists (
    select 1 from public.company_invites
    where company_id = target_company and email = clean_email and status = 'pending'
      and expires_at > now()
  ) then
    raise exception 'already_invited' using errcode = '23505', detail = 'That email already has an invite';
  end if;
  -- An expired invite for the same email is closed so a new one can be made.
  update public.company_invites set status = 'cancelled'
   where company_id = target_company and email = clean_email and status = 'pending';

  if invite_role <> 'subcontractor' then
    select seat_limit into plan_limit from public.company_plans where company_id = target_company;
    if private.seats_used(target_company) >= coalesce(plan_limit, 0) then
      raise exception 'seat_limit' using errcode = 'PT402', detail = 'Every seat on the plan is in use';
    end if;
  end if;

  insert into public.company_invites (company_id, email, role, custom_role_id, token_hash,
    invited_by, request_key)
  values (target_company, clean_email, invite_role, invite_custom_role,
    private.invite_token_hash(token), caller, invite_request_key)
  returning id into invite_id;
  return jsonb_build_object('id', invite_id, 'token', token);
end;
$$;

-- Sends an invite again: a new token (the old link stops working) and 7 more days.
create function public.resend_invite(target_invite uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text := private.new_invite_token();
  inv public.company_invites;
begin
  select * into inv from public.company_invites where id = target_invite for update;
  if not found or not private.can(inv.company_id, 'team.invite') then
    raise exception 'Invite not found' using errcode = 'P0002';
  end if;
  if inv.status <> 'pending' then
    raise exception 'This invite is no longer open' using errcode = '22023';
  end if;
  update public.company_invites
     set token_hash = private.invite_token_hash(token),
         expires_at = now() + interval '7 days',
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = target_invite;
  return jsonb_build_object('id', inv.id, 'token', token, 'email', inv.email);
end;
$$;

create function public.cancel_invite(target_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.company_invites;
begin
  select * into inv from public.company_invites where id = target_invite for update;
  if not found or not private.can(inv.company_id, 'team.invite') then
    raise exception 'Invite not found' using errcode = 'P0002';
  end if;
  if inv.status = 'pending' then
    update public.company_invites set status = 'cancelled' where id = target_invite;
  end if;
end;
$$;

-- Opening and accepting ----------------------------------------------------------------

-- What an invite link is for, so the page can say "Join North Air as a
-- technician" before anyone signs in. Anyone with the token may ask.
create function public.invite_preview(invite_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'companyName', c.name,
    'role', i.role,
    'customRoleName', r.name,
    'email', i.email,
    'invitedBy', nullif(p.display_name, ''),
    'state', case
      when i.status = 'accepted' then 'accepted'
      when i.status = 'cancelled' then 'cancelled'
      when i.expires_at <= now() then 'expired'
      else 'open' end,
    'expiresAt', i.expires_at
  )
  from public.company_invites i
  join public.companies c on c.id = i.company_id
  left join public.custom_roles r on r.id = i.custom_role_id
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = private.invite_token_hash(invite_token);
$$;

-- Joins the company. Only the account with the invited email can, once.
-- Accepting again (a retry) returns the same company.
create function public.accept_invite(invite_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  caller_email text;
  inv public.company_invites;
begin
  if caller is null or not private.session_active() then
    raise exception 'Sign in to accept the invite' using errcode = '42501';
  end if;
  select * into inv from public.company_invites
   where token_hash = private.invite_token_hash(invite_token) for update;
  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
  if inv.status = 'accepted' and inv.accepted_by = caller then
    return inv.company_id;
  end if;
  if inv.status <> 'pending' or inv.expires_at <= now() then
    raise exception 'invite_closed' using errcode = '22023', detail = 'This invite has expired or was cancelled';
  end if;
  select lower(email) into caller_email from auth.users where id = caller and email_confirmed_at is not null;
  if caller_email is distinct from inv.email then
    raise exception 'invite_wrong_account' using errcode = '42501',
      detail = 'This invite is for another email address';
  end if;

  insert into public.company_memberships (company_id, user_id, role, custom_role_id, status)
  values (inv.company_id, caller, inv.role, inv.custom_role_id, 'active')
  on conflict (company_id, user_id) do update
    set role = excluded.role, custom_role_id = excluded.custom_role_id, status = 'active',
        record_scope = null
    where public.company_memberships.status <> 'active';

  update public.company_invites
     set status = 'accepted', accepted_by = caller, accepted_at = now()
   where id = inv.id;
  return inv.company_id;
end;
$$;

-- Seats for the team screen.
create function public.company_seats(target_company uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('plan', p.plan, 'limit', p.seat_limit,
    'used', private.seats_used(target_company), 'trialEndsAt', p.trial_ends_at)
  from public.company_plans p
  where p.company_id = target_company and private.can(target_company, 'team.view');
$$;

-- The team: members with their email (which profiles don't hold), for people
-- with team.view.
create function public.team_members(target_company uuid)
returns table (
  membership_id uuid,
  user_id uuid,
  display_name text,
  email text,
  role public.company_role,
  custom_role_id uuid,
  custom_role_name text,
  status public.membership_status,
  joined_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.user_id, coalesce(p.display_name, ''), u.email::text, m.role, r.id, r.name,
         m.status, m.created_at
  from public.company_memberships m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  left join public.custom_roles r on r.id = m.custom_role_id
  where m.company_id = target_company
    and m.status <> 'removed'
    and private.can(target_company, 'team.view')
  order by (m.role = 'owner') desc, lower(coalesce(p.display_name, u.email));
$$;

-- Policies and grants ----------------------------------------------------------------

alter table public.company_plans enable row level security;
alter table public.company_invites enable row level security;

create policy company_plans_select on public.company_plans
  for select to authenticated
  using (private.can(company_id, 'team.view') or private.can(company_id, 'company.plan'));

create policy company_invites_select on public.company_invites
  for select to authenticated
  using (private.can(company_id, 'team.invite') or private.can(company_id, 'team.manage'));

revoke all on public.company_plans, public.company_invites from anon, authenticated;
grant select on public.company_plans to authenticated;
-- Never the token hash.
grant select (id, company_id, email, role, custom_role_id, status, expires_at, invited_by,
  accepted_by, accepted_at, sent_count, last_sent_at, created_at, updated_at)
  on public.company_invites to authenticated;
grant all on public.company_plans, public.company_invites to service_role;

revoke all on function private.seats_used(uuid) from public;
revoke all on function private.can_grant_role(uuid, public.company_role, uuid) from public;
revoke all on function private.invite_token_hash(text) from public;
revoke all on function private.new_invite_token() from public;
revoke all on function public.create_invite(uuid, text, public.company_role, uuid, uuid) from public, anon;
revoke all on function public.resend_invite(uuid) from public, anon;
revoke all on function public.cancel_invite(uuid) from public, anon;
revoke all on function public.invite_preview(text) from public;
revoke all on function public.accept_invite(text) from public, anon;
revoke all on function public.company_seats(uuid) from public, anon;
revoke all on function public.team_members(uuid) from public, anon;
grant execute on function private.seats_used(uuid) to authenticated;
grant execute on function private.can_grant_role(uuid, public.company_role, uuid) to authenticated;
grant execute on function public.create_invite(uuid, text, public.company_role, uuid, uuid) to authenticated;
grant execute on function public.resend_invite(uuid) to authenticated;
grant execute on function public.cancel_invite(uuid) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.company_seats(uuid) to authenticated;
grant execute on function public.team_members(uuid) to authenticated;
