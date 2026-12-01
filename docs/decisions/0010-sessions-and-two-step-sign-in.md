# 0010: Signed-in devices and two-step sign-in

- Status: Accepted (part of the Phase 02 plan the owner approved on 2026-12-01)
- Date: 2026-12-01

## Context

Supabase access tokens are signed JWTs that stay valid until they expire (one
hour by default), even after the person signs that device out. Owners and
accountants see money, payroll and company settings, so a stolen password
should not be enough to reach them. Field crews share phones and lose them.

## Decision

- **Signed-out devices lose access at once.** Every authenticated API request
  calls `session_status()`, which checks that the token's `session_id` still
  exists in `auth.sessions`; a missing session returns `401 session_revoked`.
  Row-level security checks the same thing (`private.session_active()` inside
  `is_member`, `has_role`, `shares_company` and `create_company`), so a token
  used directly against the Data API gets no rows either.
- **People can see and end their own sessions.** `my_sessions()` lists device,
  last activity and whether it is this device; `revoke_session(id)` ends one of
  the caller's own sessions and writes `session.revoked` to the audit log. The
  API exposes them as `GET /v1/sessions` and `DELETE /v1/sessions/:id`. Web
  and mobile also offer "sign out all other devices".
- **Two-step sign-in uses authenticator apps (TOTP) from Supabase Auth.** It is
  required for owners and accountants (`MFA_REQUIRED_ROLES`) and optional for
  everyone else. Anyone who has turned it on must enter a code after each
  password, email-code or reset sign-in.
- **It is enforced in three places:** the web and mobile apps send the person
  to the code screen; the API returns `403 mfa_required` on company routes when
  the role requires it and the session is not `aal2`; and the database lets an
  owner change company settings only from an `aal2` session.
- **Recovery is a second authenticator app** for now. People can add more than
  one, and owners and accountants cannot remove their last one. Printed
  recovery codes are not built yet; if someone loses every app, support resets
  it after checking identity (a manual, audited process to define with the
  owner before launch).

## Consequences

- One extra small database call per API request. If that shows up in latency
  later, a short cache keyed by session id can be added.
- SMS and passkeys are not used for the second step. Passkeys as a first step
  arrive in step 8, turned off.
- Rollback of this step restores the earlier function definitions and turns
  the check off; sessions and factors stay in Supabase Auth.
