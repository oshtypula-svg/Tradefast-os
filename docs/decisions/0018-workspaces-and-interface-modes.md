# 0018: Workspaces and interface modes

- Status: Accepted (Phase 03 step 7; built with the plan's defaults)
- Date: 2026-12-01

## Context

The master specification asks for owner, office, field and customer
workspaces, and Simple, Professional and Advanced interface modes that are
independent of the subscription. The Phase 03 plan set the default: Simple
for technicians, installers, apprentices and subcontractors, Professional for
everyone else, and anyone can switch their own.

## Decision

- **Workspace follows the role** (`ROLE_WORKSPACE` in
  `@tradefast/permissions`): owner and general manager get the owner
  workspace; office manager, dispatcher, salesperson, project manager and
  accountant the office workspace; technician, installer, apprentice and
  subcontractor the field workspace. A custom role keeps the built-in role it
  was made from. It is not stored. The customer workspace arrives with the
  portal (Phase 12), platform admin with Phase 18.
- **Interface mode is the person's own choice per company**, stored as
  `company_memberships.interface_mode` (null = the role's default). Only
  `set_interface_mode` changes it, and only for the caller; changes are
  audited by the membership audit trigger.
- **Modes never grant anything.** Navigation shows an area only when the
  person's permissions open it (`SECTION_RULES`, `visibleSections`).
  Simple then keeps to the workspace's essentials; Professional shows
  everything the person may open; Advanced shows the same with denser
  layouts and extra command palette entries. Opening an area directly that
  the person can't use says so; records are still refused by the API and
  database.
- **Homes:** web shows the business dashboard (owner), "Today at the office"
  (office) or "My work" (field); money figures only with `money.finances`.
  The phone shows My Work for field roles and the day at a glance for
  owners and office staff. Tabs hide Schedule and Customers without the
  permission. All figures are still fictional sample data.
- **Shells:** a "New" quick-create menu and the command palette list only
  what the person may make and open. Global search fills in as records
  arrive.
- **Onboarding:** the workspace step is now shown: the person setting up
  picks their own mode.
- **API:** `GET /v1/workspace` returns `{ workspace, mode, defaultMode,
chosen }`; `PUT /v1/workspace` with `{ mode }` (null for the default).
  Any active member may use both for themselves.

## Rollback

`supabase/rollbacks/20261202060000_workspaces.down.sql` drops the two
functions, the column and the type. Everyone goes back to their role's
default mode.
