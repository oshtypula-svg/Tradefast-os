# 0012: Phase 02 security pass: sign-in audit, headers and pre-launch items

- Status: Accepted (Phase 02 step 9)
- Date: 2026-12-01

## Context

Step 9 of the approved Phase 02 plan reviews sign-in and company accounts as
a whole before the phase is called done: cross-company access on every
surface, the audit log, accessibility in every theme, and the web app's
browser protections.

## Decision

- **Sign-ins are audited in `audit.events`,** next to company and membership
  changes: `session.created` (any sign-in method, with the browser),
  `session.two_step_passed`, `session.revoked`, `sign_in.failed` (wrong
  password for a known account) and `two_step.failed` (wrong app code), plus
  the recovery code events from decision 0010. Failures come from two Supabase
  Auth hooks that only record and never block, so Auth's own limits still
  apply. On hosted Supabase these two hooks need the Team plan or above; until
  that is decided, hosted failed sign-ins are visible only in Supabase's Auth
  logs. Wrong passwords for unknown emails are not recorded (no account to
  attach them to).
- **Web pages cannot be framed** (`X-Frame-Options: DENY`, CSP
  `frame-ancestors 'none'`), send `nosniff`, a limited referrer and a
  Permissions-Policy that turns off camera, microphone, location and payment
  APIs and allows passkeys only for this site. HSTS is sent when the site URL
  is https. Session and company cookies are HttpOnly, SameSite=Lax and Secure
  in production builds.
- **Cross-company checks run on every surface:** database tests for every
  table, API tests, and browser tests that forge the company on web (cookie)
  and on mobile (stored setting), then call the API and the Data API directly
  with a real token.
- **Accessibility:** axe runs on every Phase 02 screen in light, dark and
  outdoor themes on web, and light and dark on the mobile web build.

## Pre-launch items (not done in Phase 02)

- A script Content-Security-Policy with nonces for Next.js.
- The Permissions-Policy will need camera (photos) and location (time
  tracking) when those phases add them.
- Decide the hosted Supabase plan for the audit hooks and leaked-password
  checks, and the support process for someone who loses both phone and
  recovery codes (decision 0010).
- Real email delivery (SMTP), production rate limits and CAPTCHA on sign-up.
- A penetration test, as the kit requires before real customer data.
