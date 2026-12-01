# 0015: Managing the team: roles, status and per-person permissions

- Status: Accepted (Phase 03 step 4; built with the plan's defaults)
- Date: 2026-12-01

## Context

After people join, managers need to change their role, narrow which records
they see, grant or block single permissions, and suspend or remove them.
Decision 0013 defined the model (role templates, custom roles, overrides,
record scope); this decision covers who may change it and how.

## Decision

- **Who:** `team.manage` (owners after two-step sign-in, and general managers
  by default). Office managers invite but don't manage.
- **Limits, checked in the database** (`private.managed_membership`):
  - Nobody changes their own role, status, scope or permissions.
  - Only owners change, suspend or remove owners, or make someone an owner.
  - A manager can only change people whose role is within their own
    permissions, can only give roles within their own permissions
    (`can_grant_role`), and can only grant a permission they have. Blocking
    is always allowed.
- **Functions:** `change_member_role`, `set_member_status`, `set_member_scope`,
  `set_member_override` and `member_access`, each `security definer` with
  the checks above and audited through the existing membership and override
  triggers. A person in another company is "not found", never "forbidden".
- **Seats:** reactivating someone, or moving a subcontractor to a paid role,
  needs a free seat (`seat_limit_reached`). Suspending frees the seat.
- **Status:** suspended people keep their membership and settings but lose
  every permission at once (every check reads the membership). Removed people
  lose access on their next request on every device; their per-person
  permissions are deleted; their records and the audit trail stay. Only a
  new invite brings a removed person back.
- **API:** `GET/PATCH /v1/team/members/:id` and
  `PUT /v1/team/members/:id/overrides/:permission` (`{ "effect": "grant" |
"deny" | null }`). PATCH applies role, then scope, then status; each is
  safe to repeat, so no idempotency key is needed. New error code
  `member_not_found` (404).
- **Apps:** the web member page (`/team/<id>`) changes role, record scope,
  every single permission (grouped, "Role default / Allow / Block") and
  status, with a confirm step for removal. The mobile member screen changes
  role and status and lists the person's single-permission changes;
  changing single permissions on the phone is not built yet (recorded in
  DEVELOPMENT_STATUS.md, not dropped).

## Consequences

- The web app and API stay thin: the database is the only place that decides.
- A role change that would exceed the seat limit fails cleanly and leaves
  nothing half-changed; a PATCH that changes several things may apply the
  earlier ones before a later one is refused. The response always returns the
  person's current access, so the screen shows the truth.

## Rollback

`supabase/rollbacks/20261202030000_team_management.down.sql` drops the five
functions and two helpers. No tables or data change.
