# 0014: Team invitations, seats and invite email

- Status: Accepted (Phase 03 step 3; built with the plan's defaults)
- Date: 2026-12-01

## Context

Owners need to bring their team in. The plan asks for invites by email with
a role, single use and expiring, a seat limit from the plan, and an accept
flow on web and mobile for new and existing accounts.

## Decision

- **Invites** (`company_invites`) hold the email (lower case), role, optional
  custom role, status and expiry (7 days). The link carries a 256-bit random
  token; only its SHA-256 hash is stored, the hash is never readable through
  the Data API, and the audit log leaves it out. Sending again makes a new
  token, so the old link stops working.
- **Who can invite:** `team.invite` (owners, general managers and office
  managers by default). Nobody can invite to a role with permissions they
  don't have themselves, and only owners can invite owners
  (`private.can_grant_role`, mirrored by `grantableRoles()`).
- **Accepting** needs a signed-in account whose confirmed email matches the
  invite. It is retry-safe. A removed person who is invited again gets their
  membership back with the new role; their history stays.
- **Seats** (`company_plans`) are the thin entitlement slice from decision
  0005: every company starts on a 14-day trial with the Professional plan's
  5 seats. Active members and open invites use a seat; subcontractors are
  free. Billing and plan changes come in Phase 18; until then only the
  service role can change a plan.
- **Invite email** goes through a small `Mailer` in the API. Locally it posts
  to Mailpit's send API, so nothing leaves the machine. The plan said
  "Supabase Auth's local mailer", but Auth only sends its own sign-in emails,
  so the API sends invites itself. Without a mailer, the invite still works:
  the person who invited sees the link to share. Choosing a hosted email
  provider costs money and needs owner approval.
- **Links** point at the web app (`APP_URL`). The web and mobile apps both
  have `/invite/<token>`. A browser or phone that opens a link remembers it
  (a 7-day cookie on web, a device setting on mobile), so someone who signs
  up from it comes back to it after confirming their email instead of being
  asked to set up their own company.

## Consequences

- Phase 18 replaces the trial default with real plans and billing, and must
  keep subcontractors free.
- A hosted email provider is an open decision before any real use.
- Rollback: `supabase/rollbacks/20261202020000_team_invites.down.sql`. Open
  invites stop working; people who joined stay members.
