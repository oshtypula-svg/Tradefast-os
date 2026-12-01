-- Phase 03 step 1: permissions.
--
-- 1. A global catalog of permissions and a default template for each of the
--    eleven built-in roles. packages/permissions/src/catalog.ts is the source
--    of truth; a test checks this file matches it.
-- 2. Companies can make their own roles from a built-in one (custom_roles),
--    and give one person extra or fewer permissions (membership_overrides).
--    Changing these arrives in steps 4 and 5; this step stores and checks.
-- 3. private.can(company, permission) is the one check every policy and
--    function uses from now on. Owners always pass. Owners and accountants
--    pass nothing until two-step sign-in (aal2) in the current session.

create type public.permission_kind as enum ('action', 'record', 'money');
create type public.record_scope as enum ('all', 'assigned');
create type public.override_effect as enum ('grant', 'deny');

-- Global reference data -------------------------------------------------------

create table public.permissions (
  key text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  kind public.permission_kind not null,
  group_key text not null,
  sort_order int not null unique
);

comment on table public.permissions is
  'The permission catalog. Global reference data, the same for every company.';

create table public.role_templates (
  role public.company_role primary key,
  record_scope public.record_scope not null,
  spend_limit_minor bigint check (spend_limit_minor >= 0),
  refund_limit_minor bigint check (refund_limit_minor >= 0),
  discount_limit_bp int check (discount_limit_bp between 0 and 10000)
);

comment on table public.role_templates is
  'Defaults for each built-in role. Limits: null is no limit, 0 needs approval every time.';

create table public.role_template_permissions (
  role public.company_role not null references public.role_templates (role),
  permission text not null references public.permissions (key),
  primary key (role, permission),
  check (role <> 'owner')
);

comment on table public.role_template_permissions is
  'Default permissions per built-in role. Owners are not listed: they have every permission.';

-- Company roles and per-person changes ----------------------------------------

create table public.custom_roles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  based_on public.company_role not null check (based_on <> 'owner'),
  record_scope public.record_scope not null,
  spend_limit_minor bigint check (spend_limit_minor >= 0),
  refund_limit_minor bigint check (refund_limit_minor >= 0),
  discount_limit_bp int check (discount_limit_bp between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id)
);

create unique index custom_roles_name_idx on public.custom_roles (company_id, lower(btrim(name)));

comment on table public.custom_roles is
  'A company''s own role, made from a built-in one. People given it keep that built-in role.';

create table public.custom_role_permissions (
  id uuid primary key default gen_random_uuid(),
  custom_role_id uuid not null,
  company_id uuid not null,
  permission text not null references public.permissions (key),
  unique (custom_role_id, permission),
  foreign key (custom_role_id, company_id)
    references public.custom_roles (id, company_id) on delete cascade
);

create index custom_role_permissions_company_idx on public.custom_role_permissions (company_id);

alter table public.company_memberships
  add constraint company_memberships_id_company_key unique (id, company_id),
  add column custom_role_id uuid,
  add column record_scope public.record_scope,
  add constraint company_memberships_custom_role_fkey
    foreign key (custom_role_id, company_id)
    references public.custom_roles (id, company_id) on delete set null (custom_role_id);

comment on column public.company_memberships.custom_role_id is
  'The company''s own role for this person, if any. Must be made from the person''s built-in role.';
comment on column public.company_memberships.record_scope is
  'Overrides the role''s record scope for this person; null uses the role''s.';

create table public.membership_overrides (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null,
  company_id uuid not null,
  permission text not null references public.permissions (key),
  effect public.override_effect not null,
  created_at timestamptz not null default now(),
  unique (membership_id, permission),
  foreign key (membership_id, company_id)
    references public.company_memberships (id, company_id) on delete cascade
);

create index membership_overrides_company_idx on public.membership_overrides (company_id);

comment on table public.membership_overrides is
  'Grants or denies one permission to one person, over their role. A deny always wins.';

-- Rules the tables can't express alone -----------------------------------------

-- A custom role must be made from the person's built-in role, and owners have
-- no custom role, scope or overrides: they can't be limited.
create function private.check_membership_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role = 'owner' then
    new.custom_role_id := null;
    new.record_scope := null;
  elsif new.custom_role_id is not null and not exists (
    select 1 from public.custom_roles r
    where r.id = new.custom_role_id and r.based_on = new.role
  ) then
    raise exception 'A custom role must be made from the person''s role' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger company_memberships_check_role
  before insert or update of role, custom_role_id, record_scope on public.company_memberships
  for each row execute function private.check_membership_role();

-- Changing a person to owner clears their overrides.
create function private.clear_owner_overrides()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.membership_overrides where membership_id = new.id;
  return new;
end;
$$;

create trigger company_memberships_clear_owner_overrides
  after update of role on public.company_memberships
  for each row when (new.role = 'owner' and old.role <> 'owner')
  execute function private.clear_owner_overrides();

create function private.check_override()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.company_memberships m
    where m.id = new.membership_id and m.role = 'owner'
  ) then
    raise exception 'Owners have every permission and can''t be limited' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger membership_overrides_check
  before insert or update on public.membership_overrides
  for each row execute function private.check_override();

-- A custom role in use can't be moved to another built-in role.
create function private.check_custom_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.based_on <> old.based_on and exists (
    select 1 from public.company_memberships m where m.custom_role_id = new.id
  ) then
    raise exception 'People have this role; it can''t be moved to another built-in role'
      using errcode = '23514';
  end if;
  new.name := btrim(new.name);
  return new;
end;
$$;

create trigger custom_roles_check_change
  before update on public.custom_roles
  for each row execute function private.check_custom_role_change();

create trigger custom_roles_updated_at
  before update on public.custom_roles
  for each row execute function private.set_updated_at();

create trigger custom_roles_audit
  after insert or update or delete on public.custom_roles
  for each row execute function private.write_audit();

create trigger custom_role_permissions_audit
  after insert or update or delete on public.custom_role_permissions
  for each row execute function private.write_audit();

create trigger membership_overrides_audit
  after insert or update or delete on public.membership_overrides
  for each row execute function private.write_audit();

-- Checks ------------------------------------------------------------------------

-- Roles that must pass two-step sign-in before they can do anything.
create function private.role_needs_two_step(r public.company_role)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select r in ('owner', 'accountant');
$$;

-- What one person may do in one company, ignoring the session. Owners get
-- every permission; others get their custom role's or built-in role's
-- permissions, plus grants, minus denies.
create function private.permission_set(target_company uuid, target_user uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with m as (
    select id, role, custom_role_id
    from public.company_memberships
    where company_id = target_company and user_id = target_user and status = 'active'
  ),
  granted as (
    select p.key from m cross join public.permissions p where m.role = 'owner'
    union
    select t.permission from m
      join public.role_template_permissions t on t.role = m.role
      where m.role <> 'owner' and m.custom_role_id is null
    union
    select c.permission from m
      join public.custom_role_permissions c on c.custom_role_id = m.custom_role_id
      where m.role <> 'owner'
    union
    select o.permission from m
      join public.membership_overrides o on o.membership_id = m.id
      where m.role <> 'owner' and o.effect = 'grant'
  )
  select coalesce(array_agg(g.key order by p.sort_order), '{}')
  from granted g
  join public.permissions p on p.key = g.key
  where not exists (
    select 1 from m
    join public.membership_overrides o on o.membership_id = m.id
    where m.role <> 'owner' and o.effect = 'deny' and o.permission = g.key
  );
$$;

-- The check policies and functions use: a live session, an active
-- membership, two-step sign-in where the role needs it, and the permission.
create function private.can(target_company uuid, permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.session_active()
    and exists (
      select 1 from public.company_memberships m
      where m.company_id = target_company
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and (not private.role_needs_two_step(m.role) or private.is_aal2())
    )
    and permission = any (private.permission_set(target_company, (select auth.uid())));
$$;

-- The caller's role, permissions, scope and limits in one company, for the
-- API and the apps. Null when the caller is not an active member.
create function public.my_permissions(target_company uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'role', m.role,
    'customRoleId', case when m.role = 'owner' then null else r.id end,
    'customRoleName', case when m.role = 'owner' then null else r.name end,
    'permissions', case
      when private.role_needs_two_step(m.role) and not private.is_aal2() then '[]'::jsonb
      else to_jsonb(private.permission_set(m.company_id, m.user_id))
    end,
    'recordScope', case when m.role = 'owner' then 'all'
      else coalesce(m.record_scope, r.record_scope, t.record_scope)::text end,
    'limits', case when m.role = 'owner' or r.id is null then jsonb_build_object(
        'spendMinor', t.spend_limit_minor,
        'refundMinor', t.refund_limit_minor,
        'discountBp', t.discount_limit_bp)
      else jsonb_build_object(
        'spendMinor', r.spend_limit_minor,
        'refundMinor', r.refund_limit_minor,
        'discountBp', r.discount_limit_bp) end,
    'twoStepSatisfied', not private.role_needs_two_step(m.role) or private.is_aal2()
  )
  from public.company_memberships m
  join public.role_templates t on t.role = m.role
  left join public.custom_roles r on r.id = m.custom_role_id and m.role <> 'owner'
  where m.company_id = target_company
    and m.user_id = (select auth.uid())
    and m.status = 'active'
    and private.session_active();
$$;

revoke all on function private.role_needs_two_step(public.company_role) from public;
revoke all on function private.permission_set(uuid, uuid) from public;
revoke all on function private.can(uuid, text) from public;
revoke all on function public.my_permissions(uuid) from public, anon;
grant execute on function private.role_needs_two_step(public.company_role) to authenticated;
grant execute on function private.can(uuid, text) to authenticated;
grant execute on function public.my_permissions(uuid) to authenticated;

-- Policies ------------------------------------------------------------------------

-- Company profile: anyone with company.edit (owners after two-step sign-in,
-- which can() already requires).
drop policy companies_update on public.companies;
create policy companies_update on public.companies
  for update to authenticated
  using (private.can(id, 'company.edit'))
  with check (private.can(id, 'company.edit'));

-- Memberships: your own, or everyone's with team.view. Subcontractors and
-- field roles no longer see the whole team list.
drop policy company_memberships_select on public.company_memberships;
create policy company_memberships_select on public.company_memberships
  for select to authenticated
  using (
    (user_id = (select auth.uid()) and private.session_active())
    or private.can(company_id, 'team.view')
  );

alter table public.permissions enable row level security;
alter table public.role_templates enable row level security;
alter table public.role_template_permissions enable row level security;
alter table public.custom_roles enable row level security;
alter table public.custom_role_permissions enable row level security;
alter table public.membership_overrides enable row level security;

create policy permissions_select on public.permissions
  for select to authenticated using (true);
create policy role_templates_select on public.role_templates
  for select to authenticated using (true);
create policy role_template_permissions_select on public.role_template_permissions
  for select to authenticated using (true);

-- Custom roles: members see their own company's roles (names show on the
-- team list); permissions inside them need team.view.
create policy custom_roles_select on public.custom_roles
  for select to authenticated
  using (private.is_member(company_id));
create policy custom_role_permissions_select on public.custom_role_permissions
  for select to authenticated
  using (private.can(company_id, 'team.view'));

-- Overrides: your own, or anyone's with team.manage.
create policy membership_overrides_select on public.membership_overrides
  for select to authenticated
  using (
    private.can(company_id, 'team.manage')
    or (private.session_active() and exists (
      select 1 from public.company_memberships m
      where m.id = membership_id and m.user_id = (select auth.uid())
    ))
  );

revoke all on public.permissions, public.role_templates, public.role_template_permissions,
  public.custom_roles, public.custom_role_permissions, public.membership_overrides
  from anon, authenticated;
grant select on public.permissions, public.role_templates, public.role_template_permissions,
  public.custom_roles, public.custom_role_permissions, public.membership_overrides
  to authenticated;
grant all on public.permissions, public.role_templates, public.role_template_permissions,
  public.custom_roles, public.custom_role_permissions, public.membership_overrides
  to service_role;

-- Catalog and templates (generated: pnpm --filter @tradefast/permissions gen:sql) --

insert into public.permissions (key, kind, group_key, sort_order) values
  ('company.edit', 'action', 'company', 1),
  ('company.plan', 'action', 'company', 2),
  ('audit.view', 'action', 'company', 3),
  ('data.import', 'action', 'company', 4),
  ('data.export', 'action', 'company', 5),
  ('team.view', 'action', 'team', 6),
  ('team.invite', 'action', 'team', 7),
  ('team.manage', 'action', 'team', 8),
  ('roles.manage', 'action', 'team', 9),
  ('customers.view', 'record', 'customers', 10),
  ('customers.edit', 'record', 'customers', 11),
  ('customers.delete', 'record', 'customers', 12),
  ('equipment.view', 'record', 'customers', 13),
  ('equipment.edit', 'record', 'customers', 14),
  ('leads.view', 'record', 'sales', 15),
  ('leads.edit', 'record', 'sales', 16),
  ('estimates.view', 'record', 'sales', 17),
  ('estimates.edit', 'record', 'sales', 18),
  ('estimates.send', 'record', 'sales', 19),
  ('estimates.approve', 'record', 'sales', 20),
  ('pricebook.view', 'record', 'sales', 21),
  ('pricebook.edit', 'record', 'sales', 22),
  ('memberships.view', 'record', 'sales', 23),
  ('memberships.edit', 'record', 'sales', 24),
  ('schedule.view', 'record', 'work', 25),
  ('schedule.edit', 'record', 'work', 26),
  ('jobs.view', 'record', 'work', 27),
  ('jobs.edit', 'record', 'work', 28),
  ('jobs.delete', 'record', 'work', 29),
  ('projects.view', 'record', 'work', 30),
  ('projects.edit', 'record', 'work', 31),
  ('invoices.view', 'record', 'billing', 32),
  ('invoices.edit', 'record', 'billing', 33),
  ('invoices.send', 'record', 'billing', 34),
  ('invoices.void', 'record', 'billing', 35),
  ('payments.record', 'record', 'billing', 36),
  ('payments.refund', 'record', 'billing', 37),
  ('time.view_all', 'record', 'operations', 38),
  ('time.approve', 'record', 'operations', 39),
  ('inventory.view', 'record', 'operations', 40),
  ('inventory.edit', 'record', 'operations', 41),
  ('purchasing.view', 'record', 'operations', 42),
  ('purchasing.edit', 'record', 'operations', 43),
  ('purchasing.approve', 'record', 'operations', 44),
  ('expenses.view', 'record', 'operations', 45),
  ('expenses.edit', 'record', 'operations', 46),
  ('reports.view', 'record', 'insight', 47),
  ('marketing.view', 'record', 'insight', 48),
  ('marketing.edit', 'record', 'insight', 49),
  ('ai.use', 'action', 'insight', 50),
  ('ai_manager.manage', 'action', 'insight', 51),
  ('money.costs', 'money', 'money', 52),
  ('money.margins', 'money', 'money', 53),
  ('money.pay_rates', 'money', 'money', 54),
  ('money.finances', 'money', 'money', 55);

insert into public.role_templates (role, record_scope, spend_limit_minor, refund_limit_minor, discount_limit_bp) values
  ('owner', 'all', null, null, null),
  ('general_manager', 'all', null, null, null),
  ('office_manager', 'all', 0, 0, 0),
  ('dispatcher', 'all', 0, 0, 0),
  ('salesperson', 'all', 0, 0, 0),
  ('project_manager', 'all', 0, 0, 0),
  ('technician', 'assigned', 0, 0, 0),
  ('installer', 'assigned', 0, 0, 0),
  ('apprentice', 'assigned', 0, 0, 0),
  ('accountant', 'all', 0, null, 0),
  ('subcontractor', 'assigned', 0, 0, 0);

insert into public.role_template_permissions (role, permission) values
  ('general_manager', 'company.edit'),
  ('general_manager', 'company.plan'),
  ('general_manager', 'audit.view'),
  ('general_manager', 'data.import'),
  ('general_manager', 'data.export'),
  ('general_manager', 'team.view'),
  ('general_manager', 'team.invite'),
  ('general_manager', 'team.manage'),
  ('general_manager', 'customers.view'),
  ('general_manager', 'customers.edit'),
  ('general_manager', 'customers.delete'),
  ('general_manager', 'equipment.view'),
  ('general_manager', 'equipment.edit'),
  ('general_manager', 'leads.view'),
  ('general_manager', 'leads.edit'),
  ('general_manager', 'estimates.view'),
  ('general_manager', 'estimates.edit'),
  ('general_manager', 'estimates.send'),
  ('general_manager', 'estimates.approve'),
  ('general_manager', 'pricebook.view'),
  ('general_manager', 'pricebook.edit'),
  ('general_manager', 'memberships.view'),
  ('general_manager', 'memberships.edit'),
  ('general_manager', 'schedule.view'),
  ('general_manager', 'schedule.edit'),
  ('general_manager', 'jobs.view'),
  ('general_manager', 'jobs.edit'),
  ('general_manager', 'jobs.delete'),
  ('general_manager', 'projects.view'),
  ('general_manager', 'projects.edit'),
  ('general_manager', 'invoices.view'),
  ('general_manager', 'invoices.edit'),
  ('general_manager', 'invoices.send'),
  ('general_manager', 'invoices.void'),
  ('general_manager', 'payments.record'),
  ('general_manager', 'payments.refund'),
  ('general_manager', 'time.view_all'),
  ('general_manager', 'time.approve'),
  ('general_manager', 'inventory.view'),
  ('general_manager', 'inventory.edit'),
  ('general_manager', 'purchasing.view'),
  ('general_manager', 'purchasing.edit'),
  ('general_manager', 'purchasing.approve'),
  ('general_manager', 'expenses.view'),
  ('general_manager', 'expenses.edit'),
  ('general_manager', 'reports.view'),
  ('general_manager', 'marketing.view'),
  ('general_manager', 'marketing.edit'),
  ('general_manager', 'ai.use'),
  ('general_manager', 'ai_manager.manage'),
  ('general_manager', 'money.costs'),
  ('general_manager', 'money.margins'),
  ('general_manager', 'money.pay_rates'),
  ('general_manager', 'money.finances'),
  ('office_manager', 'data.import'),
  ('office_manager', 'data.export'),
  ('office_manager', 'team.view'),
  ('office_manager', 'team.invite'),
  ('office_manager', 'customers.view'),
  ('office_manager', 'customers.edit'),
  ('office_manager', 'equipment.view'),
  ('office_manager', 'equipment.edit'),
  ('office_manager', 'leads.view'),
  ('office_manager', 'leads.edit'),
  ('office_manager', 'estimates.view'),
  ('office_manager', 'estimates.edit'),
  ('office_manager', 'estimates.send'),
  ('office_manager', 'pricebook.view'),
  ('office_manager', 'memberships.view'),
  ('office_manager', 'memberships.edit'),
  ('office_manager', 'schedule.view'),
  ('office_manager', 'schedule.edit'),
  ('office_manager', 'jobs.view'),
  ('office_manager', 'jobs.edit'),
  ('office_manager', 'projects.view'),
  ('office_manager', 'invoices.view'),
  ('office_manager', 'invoices.edit'),
  ('office_manager', 'invoices.send'),
  ('office_manager', 'payments.record'),
  ('office_manager', 'time.view_all'),
  ('office_manager', 'inventory.view'),
  ('office_manager', 'purchasing.view'),
  ('office_manager', 'purchasing.edit'),
  ('office_manager', 'expenses.view'),
  ('office_manager', 'expenses.edit'),
  ('office_manager', 'reports.view'),
  ('office_manager', 'marketing.view'),
  ('office_manager', 'ai.use'),
  ('office_manager', 'money.costs'),
  ('office_manager', 'money.margins'),
  ('dispatcher', 'team.view'),
  ('dispatcher', 'customers.view'),
  ('dispatcher', 'customers.edit'),
  ('dispatcher', 'equipment.view'),
  ('dispatcher', 'leads.view'),
  ('dispatcher', 'estimates.view'),
  ('dispatcher', 'memberships.view'),
  ('dispatcher', 'schedule.view'),
  ('dispatcher', 'schedule.edit'),
  ('dispatcher', 'jobs.view'),
  ('dispatcher', 'jobs.edit'),
  ('dispatcher', 'projects.view'),
  ('dispatcher', 'invoices.view'),
  ('dispatcher', 'time.view_all'),
  ('dispatcher', 'inventory.view'),
  ('dispatcher', 'ai.use'),
  ('salesperson', 'customers.view'),
  ('salesperson', 'customers.edit'),
  ('salesperson', 'equipment.view'),
  ('salesperson', 'leads.view'),
  ('salesperson', 'leads.edit'),
  ('salesperson', 'estimates.view'),
  ('salesperson', 'estimates.edit'),
  ('salesperson', 'estimates.send'),
  ('salesperson', 'pricebook.view'),
  ('salesperson', 'memberships.view'),
  ('salesperson', 'memberships.edit'),
  ('salesperson', 'schedule.view'),
  ('salesperson', 'jobs.view'),
  ('salesperson', 'projects.view'),
  ('salesperson', 'marketing.view'),
  ('salesperson', 'ai.use'),
  ('project_manager', 'team.view'),
  ('project_manager', 'customers.view'),
  ('project_manager', 'customers.edit'),
  ('project_manager', 'equipment.view'),
  ('project_manager', 'equipment.edit'),
  ('project_manager', 'leads.view'),
  ('project_manager', 'estimates.view'),
  ('project_manager', 'estimates.edit'),
  ('project_manager', 'estimates.send'),
  ('project_manager', 'pricebook.view'),
  ('project_manager', 'schedule.view'),
  ('project_manager', 'schedule.edit'),
  ('project_manager', 'jobs.view'),
  ('project_manager', 'jobs.edit'),
  ('project_manager', 'projects.view'),
  ('project_manager', 'projects.edit'),
  ('project_manager', 'invoices.view'),
  ('project_manager', 'time.view_all'),
  ('project_manager', 'time.approve'),
  ('project_manager', 'inventory.view'),
  ('project_manager', 'purchasing.view'),
  ('project_manager', 'purchasing.edit'),
  ('project_manager', 'expenses.view'),
  ('project_manager', 'expenses.edit'),
  ('project_manager', 'reports.view'),
  ('project_manager', 'ai.use'),
  ('project_manager', 'money.costs'),
  ('project_manager', 'money.margins'),
  ('technician', 'customers.view'),
  ('technician', 'equipment.view'),
  ('technician', 'schedule.view'),
  ('technician', 'jobs.view'),
  ('technician', 'ai.use'),
  ('technician', 'equipment.edit'),
  ('technician', 'jobs.edit'),
  ('technician', 'estimates.view'),
  ('technician', 'estimates.edit'),
  ('technician', 'estimates.send'),
  ('technician', 'pricebook.view'),
  ('technician', 'invoices.view'),
  ('technician', 'invoices.edit'),
  ('technician', 'invoices.send'),
  ('technician', 'payments.record'),
  ('technician', 'inventory.view'),
  ('technician', 'expenses.edit'),
  ('installer', 'customers.view'),
  ('installer', 'equipment.view'),
  ('installer', 'schedule.view'),
  ('installer', 'jobs.view'),
  ('installer', 'ai.use'),
  ('installer', 'equipment.edit'),
  ('installer', 'jobs.edit'),
  ('installer', 'projects.view'),
  ('installer', 'pricebook.view'),
  ('installer', 'inventory.view'),
  ('installer', 'expenses.edit'),
  ('apprentice', 'customers.view'),
  ('apprentice', 'equipment.view'),
  ('apprentice', 'schedule.view'),
  ('apprentice', 'jobs.view'),
  ('apprentice', 'ai.use'),
  ('apprentice', 'projects.view'),
  ('accountant', 'company.plan'),
  ('accountant', 'audit.view'),
  ('accountant', 'data.export'),
  ('accountant', 'team.view'),
  ('accountant', 'customers.view'),
  ('accountant', 'estimates.view'),
  ('accountant', 'memberships.view'),
  ('accountant', 'jobs.view'),
  ('accountant', 'projects.view'),
  ('accountant', 'invoices.view'),
  ('accountant', 'invoices.edit'),
  ('accountant', 'invoices.send'),
  ('accountant', 'invoices.void'),
  ('accountant', 'payments.record'),
  ('accountant', 'payments.refund'),
  ('accountant', 'time.view_all'),
  ('accountant', 'time.approve'),
  ('accountant', 'inventory.view'),
  ('accountant', 'purchasing.view'),
  ('accountant', 'purchasing.approve'),
  ('accountant', 'expenses.view'),
  ('accountant', 'expenses.edit'),
  ('accountant', 'reports.view'),
  ('accountant', 'ai.use'),
  ('accountant', 'money.costs'),
  ('accountant', 'money.margins'),
  ('accountant', 'money.pay_rates'),
  ('accountant', 'money.finances'),
  ('subcontractor', 'customers.view'),
  ('subcontractor', 'equipment.view'),
  ('subcontractor', 'schedule.view'),
  ('subcontractor', 'jobs.view'),
  ('subcontractor', 'jobs.edit'),
  ('subcontractor', 'projects.view');

