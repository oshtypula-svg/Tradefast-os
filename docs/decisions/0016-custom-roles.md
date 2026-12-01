# 0016: Custom roles

- Status: Accepted (Phase 03 step 5; built with the plan's defaults)
- Date: 2026-12-01

## Context

Built-in roles don't fit every company: a lead technician who also sends
invoices, a helper with less than an apprentice. Decision 0013 stored custom
roles; this step lets companies make and use them.

## Decision

- **Who:** `roles.manage`, which only owners have by default (after two-step
  sign-in). Anyone with `team.view` sees the company's roles, so managers can
  give them when inviting or changing someone.
- **Shape:** a name (unique in the company, ignoring case), the built-in role
  it is made from (never owner), its permissions, record scope and money
  limits (spend and refund in cents, discount in basis points; blank is no
  limit). A new role starts with its built-in role's permissions.
- **Limits:** nobody puts a permission in a role that they don't have, and
  nobody gives a role whose permissions they don't all have
  (`grantableCustomRoles`, mirrored by `can_grant_role` in the database).
- **Changes apply at once** to everyone with the role. A role in use can't
  move to another built-in role; open invites for a role that moves fall
  back to the new built-in role's defaults.
- **Deleting** a role moves its people back to the built-in role it was made
  from (their history stays); open invites for it fall back the same way.
- **Retries:** making a role takes an idempotency key; a retry returns the
  same role. Changing and deleting are naturally safe to repeat.
- **Money input** is read with integer arithmetic only (`parseMoneyToMinor`,
  `parsePercentToBp` in `@tradefast/validation`), never floats.
- **API:** `GET/POST /v1/roles`, `PUT/DELETE /v1/roles/:id`; error codes
  `role_not_found` (404) and `role_name_taken` (409).
- **Apps:** web Roles pages (list, new, edit, delete) and custom roles in the
  invite and member role pickers on web and mobile. Making and editing roles
  on the phone is not built yet (recorded in DEVELOPMENT_STATUS.md).

## Rollback

`supabase/rollbacks/20261202040000_custom_roles.down.sql` drops the three
functions and the two new columns. Custom roles already made stay.
