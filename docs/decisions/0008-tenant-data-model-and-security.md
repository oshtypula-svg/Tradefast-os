# 0008: Tenant data model and database security

- Status: Accepted (Phase 02 plan approved by the owner on 2026-12-01)
- Date: 2026-12-01

## Context

docs/SECURITY.md requires deny-by-default access, tenant row-level security plus
server checks, cross-tenant tests and an audit log. docs/DATABASE.md says every
tenant record must enforce company scope.

## Decision

- One shared Postgres database. Every tenant table has a `company_id` that
  references `public.companies`.
- Row-level security is on for every table. A table opens only through explicit
  policies and explicit grants (`auto_expose_new_tables: false`).
- Policies call small `security definer` helpers in a `private` schema
  (`is_member`, `has_role`, `shares_company`) that the Data API cannot reach.
- Writes that must stay consistent go through functions that check the caller,
  for example `public.create_company` creates the company and its owner together.
  Clients cannot insert companies or memberships directly.
- A company always keeps at least one active owner (enforced by a trigger).
- Changes to companies and memberships, and new accounts, are written by
  triggers to `audit.events`, which is append-only (updates, deletes and
  truncates are refused, even for the database owner) and readable only by
  the service role.
- Company roles are an enum of the 11 staff roles in the master spec. Customers
  (Phase 12) and platform admins (`public.platform_admins`) are not company
  members.
- Every migration has a matching file in `supabase/rollbacks/`. CI rolls all of
  them back, checks nothing is left, re-applies them and runs the database tests.

## Consequences

- Each new tenant table needs: `company_id`, RLS enabled, policies, grants,
  a rollback, and cross-company tests in `supabase/tests/`.
- Rollbacks delete data. Production rollbacks need a backup and owner approval.
