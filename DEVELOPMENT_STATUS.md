# Development status

Phases 00 and 01 merged. Phase 02 (authentication and company accounts) is
built: all 9 steps are in stacked PRs #10 to #18, waiting for the owner to
merge. Phase 03 (permissions, onboarding and workspaces) is built with the
plan's defaults: all 9 steps are in stacked PRs #19 to #27 on top of Phase
02, waiting for the owner to merge. Phases 04 to 19 not started; Phase 04
waits for the owner's approval. No hosted infrastructure, paid services
or real customer data exist.

- [x] Phase 00: Foundation and documentation
- [x] Phase 01: Brand and design system
- [ ] Phase 02: Authentication and company accounts (built, steps 1–9 in PRs #10–#18, awaiting merge)
- [ ] Phase 03: Permissions onboarding workspaces (built, steps 1–9 in PRs #19–#27, awaiting merge)
- [ ] Phase 04: CRM and equipment
- [ ] Phase 05: Estimates proposals pricebook
- [ ] Phase 06: Scheduling dispatch
- [ ] Phase 07: Jobs field operations
- [ ] Phase 08: Invoices payments
- [ ] Phase 09: Employees time tracking
- [ ] Phase 10: Job costing construction
- [ ] Phase 11: Inventory purchasing
- [ ] Phase 12: Customer portal memberships
- [ ] Phase 13: Financial management
- [ ] Phase 14: HVAC technical AI
- [ ] Phase 15: HVAC engineering
- [ ] Phase 16: Marketing SEO
- [ ] Phase 17: AI manager automation
- [ ] Phase 18: Subscriptions platform administration
- [ ] Phase 19: Production testing commercial launch

## Log

### 2026-12-01: Phase 00 foundation

- Scope: owner approved the Phase 00 plan and full product scope (no MVP
  narrowing). Baseline kit committed unchanged. Added the pnpm + Turborepo
  monorepo with 4 apps, 11 packages and 5 services as empty shells, local
  Supabase and Wrangler config, `.env.example` files, GitHub Actions CI with a
  gitleaks secret scan, decision records 0001 to 0005, and docs/SETUP.md.
- Environment: Linux cloud workspace, Node 24.23.0, pnpm 12.25.1, Docker 29.9.3.
- Tests run and results:
  - `pnpm install`: passed, lockfile committed.
  - `pnpm format:check`, `pnpm lint`, `pnpm typecheck`: passed, 19 of 19 workspaces.
  - `pnpm test`: passed, 19 workspaces, 21 tests.
  - `pnpm build`: passed. 3 Next.js apps built, Expo web export built, Worker
    bundled (`wrangler deploy --dry-run`, nothing deployed).
  - `wrangler dev`: `GET /health` returned `{"status":"ok","service":"tradefast-api"}`.
  - `next start` (web) and the Expo web export served and rendered their
    placeholder screens in headless Chromium.
  - `supabase start` and `supabase db reset`: local stack ran on Postgres 17.12.
- Not tested: native iOS and Android builds (no Mac or Expo EAS account),
  the CI workflow itself (runs on the first pull request), gitleaks (runs in CI
  only), Expo dev server on a device.
- Blockers: none for Phase 00 review.
- Next proposed task: Phase 01 (brand and design system) planning, after owner
  approval of Phase 00. Open decisions are in docs/OPEN_DECISIONS.md and
  docs/decisions/0004 and 0005.

### 2026-12-01: Phase 01 brand and design system

- Scope: owner approved the Phase 01 plan with its defaults (working name
  TradeFast, Inter, working wordmark, theme follows device, light mint #0A6E55
  and blue #2563EB). Built in stacked pull requests, one per step:
  1. Design tokens and dark, light and outdoor themes with contrast tests (#2).
  2. Inter font and type scale for web and native (#3).
  3. Working wordmark and app icon, not a final trademark (#4).
  4. Core web components and the web style guide, decision 0006 (#5).
  5. Core mobile components and the mobile style guide (#6).
  6. Web and mobile app shells with navigation for every department (#7),
     plus a follow-up wordmark accessibility fix.
  7. Living style guides: built inside steps 4 and 5, so no separate pull request.
  8. Static designs: owner dashboard, estimate builder, technician current job (#8).
  9. Decision 0007 and docs/DESIGN_SYSTEM_IMPLEMENTATION.md (#9).
- Owner reviewed the three screens and the wordmark on 2026-12-01: approved.
- Environment: Linux cloud workspace, Node 24.23.0, pnpm 12.25.1, headless
  Chromium with Playwright and axe-core 4.14.1.
- Tests run and results:
  - `pnpm check` (format, lint, typecheck, test, build): passed. Lint and
    typecheck 19 of 19 workspaces; 156 tests (136 in `@tradefast/ui`); build
    5 of 5 (3 Next.js apps, Expo web export, Worker dry run).
  - Contrast tests confirmed to fail when a color is changed to a failing value.
  - axe-core in Chromium with contrast: 0 violations on the web style guide,
    shell, dashboard and estimate in all three themes, and the mobile job
    screen in light and dark. Mobile My Work reports only the best-practice
    `region` rule for the Expo web tab bar.
  - No horizontal overflow and no touch target under 44px at iPhone 13 width.
  - CI (check and secret scan) passed on pull requests #2 to #8.
- Not tested: native iOS and Android builds and devices, screen readers on
  real devices (VoiceOver, TalkBack).
- Known gaps: mobile theme choice not persisted; RN Switch is 20px tall on web
  only. Details in docs/DESIGN_SYSTEM_IMPLEMENTATION.md.
- Blockers: none.
- Next proposed task: Phase 02 (authentication and company accounts) planning,
  after owner approval.

### 2026-12-01: Phase 02 step 1, database foundation

- Scope: migration for profiles, companies, company memberships, platform
  admins and an append-only audit log; row-level security and grants on every
  table; `create_company` function; rollback file; decision 0008.
- Tests run and results:
  - `pnpm db:test` (pgTAP): 27 of 27 passed, covering cross-company reads and
    writes, signed-out access, direct inserts, the last-owner rule, validation
    and the audit log.
  - Tests confirmed to fail when a policy is loosened (2 tests failed with a
    select-all policy on companies).
  - `pnpm db:rollback-test`: rollback left nothing behind; re-applied migration
    passed all tests.
  - `supabase db lint --level warning`: no findings.
- Not tested: the new CI database job (runs on the pull request).
- Next: step 2, API sign-in checks.

### 2026-12-01: Phase 02 step 2, API sign-in checks

- Scope: the Worker verifies Supabase access tokens (ES256 public keys from
  the project's key set, issuer, audience, expiry, role), confirms company
  membership on the server by asking the database as the user, and returns
  coded errors. Routes: `/health`, `/v1/me`, `/v1/company`. CORS only for
  listed origins. The API holds no secret keys.
- Tests run and results:
  - `pnpm --filter @tradefast/api test`: 20 of 20 passed (missing, malformed,
    forged, expired, unsigned and wrong-issuer tokens; company checks; CORS).
  - `scripts/api-smoke.sh` against `wrangler dev` and the local stack with real
    sign-ups: 8 of 8 checks passed, including each company being refused the other.
- Not tested: the API on Cloudflare (not deployed; needs approval).
- Next: step 3, shared validation and API client.

### 2026-12-01: Phase 02 step 3, shared validation and API client

- Scope: `@tradefast/types` (HVAC categories, company roles, API error codes,
  response types, with a test that they match the database enums);
  `@tradefast/validation` (sign-up, sign-in, email code, new password,
  company and company profile rules matching the database limits; passwords
  at least 10 characters and at most 72 bytes, no composition rules);
  `@tradefast/api-client` (typed API client and shared sign-in flows on
  Supabase Auth with friendly, non-revealing error messages). Local Supabase
  minimum password length raised from 6 to 10 to match. The API now uses the
  shared types.
- Tests run and results:
  - `pnpm check`: passed (19 of 19 lint, typecheck and test; 5 of 5 build).
  - `@tradefast/api-client` with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`
    and `API_URL` set, against the local stack and `wrangler dev`: 14 of 14
    passed, including real sign-up, sign-in, wrong password, sign-out, an
    unknown email asking for a code, and `/v1/me` through the API.
- Next: step 4, web sign-up and sign-in.

### 2026-12-01: Phase 02 step 4, web sign-up and sign-in

- Scope: web pages for create account, check email (link or 6-digit code),
  sign in with password, sign in with an emailed code, forgot password, and
  choose a new password; `/auth/confirm` for email links; a Next.js proxy that
  refreshes the session and sends signed-out visitors to sign-in (with a
  same-site-only return path); a second check in the workspace layout; an
  account menu with sign out and sign out on all devices. Session cookies
  are HttpOnly and SameSite=Lax. Local Supabase now requires email
  confirmation, requires a recent sign-in to change a password, expires
  email codes after 15 minutes, and uses TradeFast email templates that carry
  both a link and a code. Emails go only to the local Mailpit inbox.
- Tests run and results:
  - `pnpm check`: passed.
  - `scripts/e2e/web-auth.cjs` (Playwright, Chromium) against `next start`
    and the local stack: 23 of 23 checks passed, covering sign-up with
    errors, confirm by code and by link, unconfirmed sign-in, wrong and
    right passwords, return to the requested page, a `//evil.example` return
    path being ignored, neutral answers for unknown emails, password reset
    end to end, a used reset link being refused, the password-changed email,
    old password refused afterwards, cookie flags, and no page errors.
  - axe-core in Chromium with contrast: 0 violations on 5 sign-in pages with
    field errors showing, in light, dark and outdoor, at desktop and iPhone 13
    sizes. No horizontal overflow.
- Known gap: after "sign out on all devices", another device's access token
  stays valid until it expires (up to 1 hour); its refresh token is revoked.
  Step 7 (devices) adds a server-side session check.
- Next: step 5, mobile sign-up and sign-in.

### 2026-12-01: Phase 02 step 5, mobile sign-up and sign-in

- Scope: Expo screens for sign in with password, create account, enter an
  emailed 6-digit code (sign-up confirmation and code sign-in), and forgot
  password by code with a new password. Signed-out people only see the sign-in
  screens (`Stack.Protected`). The session is kept in the device's secure
  storage (Keychain / Keystore through expo-secure-store, split into chunks
  under the 2 KB item limit) and in localStorage on web. Optional unlock with
  Face ID, Touch ID or fingerprint, set in More > Account, which locks the app
  when it returns from the background. More > Account also has sign out and
  sign out on all devices. Mobile uses the same shared validation, error
  messages and auth client as web. A shared form field type was tightened for
  strict optional props.
- Tests run and results:
  - `pnpm check`: passed.
  - `scripts/e2e/mobile-auth.cjs` (Playwright, Chromium, iPhone 13 viewport)
    against the Expo web export and the local stack: 16 of 16 checks passed,
    covering sign-up by code, More showing the person, sign out, staying
    signed out after reload, wrong and right passwords, session surviving a
    reload, password reset by code, a neutral answer for unknown emails, axe
    with 0 violations on 3 screens, and no page errors.
- Not tested: native iOS and Android builds on a device or simulator
  (SecureStore, biometric prompt, app-lock on resume, keyboard behaviour).
  These need a device build, planned for the security pass in step 9 or later
  when a simulator is available.
- Next: step 6, create and switch companies.

### 2026-12-01: Phase 02 step 6, create and switch companies

- Scope: new company setup (name, kinds of work, time zone, address) on web and
  mobile; a signed-in person with no company sees only setup. Company switcher
  in the web top bar and in More on mobile, with "Add a company". Company
  profile page on web, editable by owners and general managers and read-only
  for everyone else. API: `POST /v1/companies` (needs an `Idempotency-Key`),
  `GET` and `PATCH /v1/company`, request bodies checked with the shared
  schemas and capped at 16 KB, field errors returned as `422 invalid_input`.
  Database: `create_company` now takes the address and a request key, kept in
  `private.company_requests` so a retried request never makes a second
  company. Decision 0009 records the approach. Also fixed three accessibility
  findings from earlier steps: the account button's name, the dashboard's
  scrollable table, and the mobile tab bar landmark on web.
- Tests run and results:
  - `pnpm check`: passed (API unit tests 31, api-client 8, web 9).
  - `pnpm db:test`: 39 of 39 (12 new: address saved, retries return the same
    company, keys are per person, keys are unreadable, signed-out refused).
  - `pnpm db:rollback-test` and `supabase db lint --fail-on warning`: passed.
  - `scripts/api-smoke.sh`: 13 of 13 against `wrangler dev`.
  - `scripts/e2e/web-companies.cjs`: 20 of 20, including a forged company
    cookie falling back to the person's own company, axe with 0 violations on
    setup, the open switcher and the profile, and no overflow at phone width.
  - `scripts/e2e/web-auth.cjs`: 24 of 24. `scripts/e2e/mobile-auth.cjs`: 24 of
    24, now including setup, adding a second company and switching.
- Not tested: native iOS and Android builds (same as step 5). Editing the
  company profile is on web only for now; mobile shows the company and
  switches between companies.
- Next: step 7, two-step sign-in (MFA) and the device and session list.

### 2026-12-01: Phase 02 step 7, two-step sign-in and signed-in devices

- Scope: two-step sign-in with an authenticator app on web and mobile, required
  for owners and accountants and optional for others; a code screen after
  password, email-code and reset sign-ins, accepting a code from any of the
  person's apps; ten single-use recovery codes shown when two-step sign-in is
  turned on, a "Lost your phone?" path that uses one and then sets up a new
  app, and "Make new recovery codes"; a Security and devices page on web and a
  Security section in More on mobile, listing authenticator apps, recovery
  codes left and signed-in devices, with per-device sign-out and "sign out all
  other devices". Signed-out devices now lose access at once: the API and the
  database both check that the token's session still exists. The API returns
  `401 session_revoked`, `403 mfa_required` and `429 rate_limited`, and adds
  `GET`/`POST /v1/recovery-codes` and `POST /v1/recovery-codes/use`. Owners
  can change company settings only after two-step sign-in. Decision 0010
  records the approach. The mobile app now reopens on the screen it was
  showing after a reload, and the QR code now draws on the mobile web build.
- Tests run and results:
  - `pnpm check`: passed (API unit tests 41, api-client 21, validation 18, ui
    137, web 9).
  - `pnpm db:test`: 66 of 66 (27 new: revoked sessions see nothing and can't
    create companies, owners need `aal2` to edit the company, people list and
    end only their own sessions, ending one is audited; recovery codes need
    `aal2`, are stored only as hashes, work once and only for their own
    account, remove the lost apps, are audited and lock after 5 wrong tries).
  - `pnpm db:rollback-test` and `supabase db lint --fail-on warning`: passed.
  - `scripts/api-smoke.sh`: 21 of 21, including a revoked device refused at
    once by both the API and the Data API.
  - `scripts/e2e/web-security.cjs`: 29 of 29. `web-companies.cjs`: 23 of 23.
    `web-auth.cjs`: 24 of 24. `mobile-auth.cjs`: 38 of 38. axe found 0
    violations on the two-step, recovery code and security screens.
- Not tested: native iOS and Android builds, the phone-only "Open
  authenticator app" and "Save or share codes" buttons. Support-assisted reset
  for someone who loses both phone and codes is a process still to define
  (decision 0010).
- Next: step 8, Apple, Google and passkey sign-in, built and turned off.

### 2026-12-01: Phase 02 step 8, Apple, Google and passkeys (built, off)

- Scope: "Continue with Apple", "Continue with Google" and "Sign in with a
  passkey" on web and mobile, hidden until turned on (`AUTH_EXTRA_METHODS` on
  web, `EXPO_PUBLIC_AUTH_EXTRA_METHODS` on mobile) and checked against the Auth
  server before use. Web: server-side OAuth with PKCE and `/auth/callback`;
  server-side passkey ceremonies, so tokens never reach page scripts; a
  Passkeys panel on the Security page to add and remove them. Mobile: native
  Sign in with Apple on iPhone, the system browser for Google (and Apple
  elsewhere), a callback screen for the web build, and passkey sign-in in the
  web build. Local Auth allows passkeys for `localhost`; Apple and Google stay
  off. New mobile dependencies, each released at least two weeks ago:
  expo-apple-authentication 58.0.3, expo-crypto 58.0.8, expo-web-browser
  58.0.8. Decision 0011 records the approach; docs/SETUP.md says how to turn
  each method on.
- Tests run and results:
  - `pnpm check`: passed (API 41, api-client 25, types 6, ui 137, web 9).
  - `scripts/e2e/web-other-sign-in.cjs off`: 4 of 4 (no buttons while off, a
    forged callback code refused). `on`: 13 of 13 (buttons show, Google still
    off on the Auth server explains itself on web and mobile, a passkey is
    added, signs in on web and in the mobile web build, the owner still enters
    the app code, a removed passkey no longer works; axe 0 violations).
  - Regression after switching the mobile client to PKCE: `mobile-auth.cjs`
    39 of 39, `web-auth.cjs` 24 of 24, `web-companies.cjs` 23 of 23,
    `web-security.cjs` 29 of 29, `api-smoke.sh` 21 of 21, `pnpm db:test` 66 of 66.
- Not tested: real Apple and Google sign-in (no accounts yet), native Apple
  sheet and system-browser sign-in on a phone, native passkeys (not built:
  they need a hosted domain linked to the app).
- Next: step 9, the security pass and wrap-up.

### 2026-12-01: Phase 02 step 9, security pass and wrap-up

- Scope: sign-ins in the audit log (every new session, passing two-step
  sign-in, and through two Auth hooks, wrong passwords and wrong app codes);
  security headers on every web page (no framing, nosniff, referrer policy,
  Permissions-Policy, HSTS on https) and Secure session cookies in production
  builds; a cross-company browser test on web and the mobile web build that
  forges the company and then calls the API and Data API directly; an axe
  sweep of every Phase 02 screen in light, dark and outdoor themes; one
  command (`pnpm e2e`) for the API smoke test and every browser test.
  Decision 0012 records the pass and the items left for before launch.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 75 of 75 (9 new: sign-ins, two-step passes and failed
    attempts are audited; token refreshes are not; people cannot call the
    hooks). Checked live as well: a wrong password through Supabase Auth
    wrote `sign_in.failed`, and the right one wrote `session.created`.
  - `pnpm db:rollback-test` and `supabase db lint --fail-on warning`: passed.
  - `pnpm e2e`: API smoke 21, web headers 11, web sign-in 24, web companies
    23, web security 29, other sign-in (off) 4, mobile sign-in 39,
    cross-company 12, themes and accessibility 46: 209 of 209.
  - `web-other-sign-in.cjs on`: 13 of 13 (step 8, run with the methods on).
- Phase 02 done criteria from the plan: cross-company database tests on every
  table, API token and membership tests, browser tests of sign-up, confirm,
  sign-in, company setup, switching and sign-out on web and the mobile web
  build, accessibility in light, dark and outdoor, and clean rollbacks: all
  pass.
- Not tested: native iOS and Android builds on devices (no Mac or Expo
  account yet), real email delivery, real Apple and Google sign-in, outdoor
  theme on mobile screens other than the style guide, a penetration test.
- Next: owner review and merge of PRs #10 to #18, in order, then the Phase 03 plan
  (permissions, onboarding, team invites) for approval.

### 2026-12-01: Phase 03 step 1, permission catalog and role templates

- Plan: https://claude.ai/artifact/Vnkq75jYKZYiK3C6t51h5A. The owner asked to
  keep going without steps from them, so it is built with the plan's
  defaults; the plan is not yet formally approved.
- Scope: a catalog of 55 permissions (action, record and money) and a
  template for each of the eleven roles in `@tradefast/permissions`, seeded
  into the database; custom roles and per-person grant and deny overrides
  (stored and checked; screens in steps 4 and 5); record scope and money
  limits; `private.can()` and `public.my_permissions()`; the company profile
  and team list policies now use permissions. Decision 0013.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 107 of 107 (32 new in permissions.test.sql: every role
    gets its template, owners and accountants need two-step sign-in, denies
    win, grants add, owners can't be limited, overrides and custom roles
    can't point into another company, custom roles replace the template and
    fit only their built-in role, changes are audited, signed-out sessions
    can do nothing). One Phase 02 test counted failed sign-ins across the
    whole database; it now counts only its own account.
  - `pnpm --filter @tradefast/permissions test`: 12 of 12, including the
    check that the migration matches the catalog.
  - `pnpm db:rollback-test` and `supabase db lint`: passed.
  - `pnpm e2e`: 209 of 209 (no Phase 02 behaviour changed).
- Not tested: nothing in the apps uses permissions yet (step 2).
- Next: step 2, API and app permission checks.

### 2026-12-01: Phase 03 step 2, API and app permission checks

- Scope: the API loads the caller's permissions from the database
  (`my_permissions`) with every company request, refuses early with
  `not_allowed`, and returns them with the company and at
  `GET /v1/permissions`. Editing the company profile now needs
  `company.edit` instead of a fixed role list (`COMPANY_PROFILE_EDITORS` is
  gone). The API client has `permissions()`; the web app loads them once per
  request into `usePermissions()`, and the mobile app keeps them in the
  company context with its own `usePermissions()`. The mobile company card
  shows a custom role's name when the person has one.
- Tests run and results:
  - `pnpm check`: passed.
  - API unit tests: 47 of 47 (new: permissions returned and scoped to the
    company; a general manager whose `company.edit` was denied is refused;
    unknown permissions from a newer database are dropped).
  - `pnpm e2e`: API smoke 24 (3 new), and every browser test as before:
    212 of 212.
- Not tested: a non-owner in the browser (no way to add one until
  invitations in step 3, which adds those browser tests).
- Next: step 3, team invitations.

### 2026-12-01: Phase 03 step 3, team invitations

- Scope: invites by email with a role (single use, 7 days, token stored only
  as a hash, only for the invited email), send again (new link) and cancel;
  a 5-seat trial plan per company with free subcontractors; the Team page on
  web and a Team screen on mobile (people, open invites, seats, invite form
  limited to roles the person may give); `/invite/<token>` on web and mobile
  for signed-out and signed-in people, coming back to the invite after
  sign-up. Invite email goes to Mailpit locally. Decision 0014.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 137 of 137 (30 new in team_invites.test.sql).
  - API unit tests: 57 of 57 (10 new). Permissions package: 13 of 13.
  - `pnpm db:rollback-test` and `supabase db lint`: passed.
  - `pnpm e2e`: 250 of 250, including the new web team test (27: invite,
    email link, sign up from the link, join, a technician's read-only
    company profile and hidden team list, send again, cancel, wrong account)
    and mobile team test (8), and 3 new mobile checks for an owner inviting.
- Not tested: a real email provider (none chosen), native iOS and Android
  builds, the system share sheet on a phone.
- Next: step 4, team management.

### 2026-12-01: Phase 03 step 4, team management

- Scope: managers with `team.manage` change a person's role and record scope,
  allow or block single permissions, and suspend, reactivate or remove them.
  Nobody changes themselves, only owners manage owners, and nobody gives more
  than they have. Reactivating, or moving a subcontractor to a paid role,
  needs a seat. Web member page with every permission; mobile member screen
  with role and status. Decision 0015.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 165 of 165 (28 new in team_management.test.sql).
  - API unit tests: 64 of 64 (7 new). API client and validation tests pass,
    with new checks for the member routes and inputs.
  - `pnpm db:rollback-test` and `supabase db lint`: passed.
  - `pnpm e2e`: 269 of 269, including 14 new web checks (open a member,
    change role, block and allow permissions, suspend, reactivate, remove,
    and the person losing and regaining access) and 7 new mobile checks (a
    general manager changes a role, suspends and reactivates on the phone).
- Not built yet (kept in scope): changing single permissions and record
  scope on the mobile app (shown read-only there for now).
- Not tested: native iOS and Android builds.
- Next: step 5, custom roles.

### 2026-12-01: Phase 03 step 5, custom roles

- Scope: owners make, change and delete company roles from a built-in role,
  with their own permissions, record scope and money limits; managers give
  them when inviting or changing someone on web and mobile. Changes apply
  at once; deleting moves people back to the built-in role. Typed amounts
  are read with integer arithmetic. Decision 0016.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 187 of 187 (22 new in custom_roles.test.sql).
  - API unit tests: 70 of 70 (6 new). Validation tests: 26 (new money
    parsing and role input checks).
  - `pnpm db:rollback-test` and `supabase db lint`: passed.
  - `pnpm e2e`: 279 of 279, including 10 new web checks (make a role, bad
    amount refused, give it, count, edit, delete and fall back) and a mobile
    check where a general manager gives a company role from the phone.
- Not built yet (kept in scope): making and editing custom roles on the
  mobile app (they can be given there).
- Not tested: native iOS and Android builds.
- Next: step 6, onboarding.

### 2026-12-01: Phase 03 step 6, onboarding

- Scope: guided company setup on web and mobile. After making a company the
  web opens setup; owners and general managers see a "Finish setting up"
  checklist on the dashboard and the phone's home screen until every step is
  done. Steps: services (HVAC categories, service radius, postal codes),
  team (invite people), settings (phone, contact email, website, units).
  Any step can be skipped and finished later. The browser preflight now
  allows PUT. Decision 0017.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 199 of 199 (12 new in onboarding.test.sql).
  - API unit tests: 75 of 75 (5 new, including the PUT preflight).
    Validation tests: 29. Types tests: onboarding step order and wrap-round.
  - `pnpm db:rollback-test` and `supabase db lint`: passed.
  - `pnpm e2e`: 304 of 304, including 20 new web onboarding checks and
    mobile checks where a general manager saves settings (bad phone refused),
    skips services, continues past team and sees the card update.
- Not built yet (kept in scope): the workspace and import setup steps; they
  are stored but hidden until steps 7 and 8 build those features.
- Not tested: native iOS and Android builds.
- Next: step 7, workspaces and interface modes.

### 2026-12-01: Phase 03 step 7, workspaces and interface modes

- Scope: owner, office and field workspaces by role, with their own home
  screens on web and the phone. Simple, Professional and Advanced modes,
  chosen per person per company (Simple by default for field roles,
  Professional for others) in Settings, the phone's More screen and the
  workspace setup step. Navigation, phone tabs, a new "New" quick-create
  menu and the command palette show only what the person's permissions
  open; areas opened directly without permission say so. Settings now has a
  page. Decision 0018.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 209 of 209 (10 new in workspaces.test.sql).
  - API unit tests: 79 of 79 (4 new). Permissions tests: 19 (6 new
    workspace and mode rules for every role). API client: 1 new test.
  - `pnpm db:rollback-test` and `supabase db lint`: passed.
  - `pnpm e2e`: all suites pass (327 checks), including new web checks for
    the technician's field home and Simple menu, switching modes, an owner's
    quick create and Advanced palette, and phone checks for modes, the
    workspace setup step and the owner's home.
- Not built yet (kept in scope): global search over records and real
  quick-create forms (each arrives with its records); the customer
  (Phase 12) and platform admin (Phase 18) workspaces.
- Not tested: native iOS and Android builds.
- Next: step 8, CSV import framework.

### 2026-12-01: Phase 03 step 8, CSV import framework

- Scope: import from a CSV file on web: choose the file, match columns
  (matched by name automatically), preview every row with its problem,
  import, and see what was skipped and why. The server checks every row
  again and makes each record through the normal path; a retried import
  runs once. Import history under Settings, Imports. Team invites are the
  first kind. The onboarding import step is now shown on web and the phone.
  Decision 0019.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 224 of 224 (15 new in imports.test.sql).
  - API unit tests: 85 of 85 (6 new). Validation tests: 39 (10 new for
    CSV reading, mapping and row checks). API client: 1 new test.
  - `pnpm db:rollback-test` and `supabase db lint`: passed.
  - `pnpm e2e`: all suites pass (340 checks), including a web import from
    the onboarding step (column matching, preview problems, a required
    column left out, import, skipped lines, history) and the phone's import
    step.
- Not built yet (kept in scope): importing from the phone; customer,
  equipment and pricebook imports (Phases 04 and 05). Proposal recorded in
  decision 0019: background runs for large imports, which needs approval.
- Not tested: native iOS and Android builds.
- Next: step 9, company settings and the Phase 03 security pass.

### 2026-12-01: Phase 03 step 9, business settings, security pass and wrap-up

- Scope: business hours, tax (name, the company's own default rate,
  registration number, prices include tax) and formats (currency, date
  format, week start) on the company, readable by every member and
  changeable with `company.edit`; web page under Settings, Business
  settings (read-only for others). Security pass: a cross-company database
  test over every Phase 03 table and function, an API permission matrix
  (every role template against 15 routes), browser cross-company checks for
  the new endpoints, and axe in three themes on the new pages, which found
  and fixed low-contrast plain links in dark. Decision 0020.
- Tests run and results:
  - `pnpm check`: passed.
  - `pnpm db:test`: 272 of 272 (10 new in company_settings.test.sql, 38 in
    phase03_isolation.test.sql).
  - API unit tests: 98 of 98 (13 new: business settings routes and the
    permission matrix). Validation: 41 in auth-company.test.ts (new hours
    and tax rules).
  - `pnpm db:rollback-test` and `supabase db lint --fail-on warning`: passed.
  - `pnpm e2e`: 361 of 361 (API smoke 24, web headers 11, web sign-in 24,
    web companies 23, web team 58, web onboarding 45, mobile team 28, web
    security 29, other sign-in (off) 4, mobile sign-in 42, cross-company 18,
    themes and accessibility 55).
- Phase 03 done criteria from the plan: permissions checked on the server
  for every route and in the database for every table, cross-company tests
  for every new table, role templates, custom roles and per-person
  permissions, team invites with seats, onboarding, workspaces and modes,
  CSV import with preview and run-once, and accessibility in light, dark
  and outdoor: all pass.
- Not built yet (kept in scope): on the phone, per-person permission
  editing, custom role editing, importing and business settings editing;
  record search and full quick-create forms (with the records in Phases 04
  to 08); customer and platform-admin workspaces (Phases 12 and 18);
  customer, equipment and pricebook imports (Phases 04 and 05); tax by
  address and holiday closures. Proposal awaiting approval: background runs
  for large imports (decision 0019).
- Not tested: native iOS and Android builds on devices, real email
  delivery, a penetration test.
- Next: owner review and merge of PRs #10 to #27, in order, and approval
  to plan Phase 04 (CRM and equipment).
