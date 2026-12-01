# 0017: Company onboarding

- Status: Accepted (Phase 03 step 6; built with the plan's defaults)
- Date: 2026-12-01

## Context

A new company lands on an empty workspace. The kit asks for guided setup
(company, services, team, imports, settings) that people can skip and come
back to, on web and mobile, without blocking real work.

## Decision

- **Steps:** company (done when the company is made), services, workspace,
  team, import, settings. Workspace and import are hidden until steps 7 and
  8 of this phase build them (`ONBOARDING_READY` in `@tradefast/types`); the
  stored step list already includes them.
- **State:** `company_onboarding` holds one row per finished step, `done` or
  `skipped`, with who and when; changes are audited. A missing row is still
  to do. New companies start with the company step done; existing companies
  were backfilled the same way.
- **Who:** `company.edit` (owners and general managers). Others never see
  the checklist.
- **Skipping is never final:** the checklist stays on the web dashboard and
  the phone's home screen until every visible step is done, and skipped
  steps link back to their page.
- **Services:** the four HVAC categories, a whole-mile service radius
  (1 to 500) and up to 200 postal codes (normalised to upper case, deduped).
- **Settings:** company phone, contact email, website (https:// added when
  left off) and units (imperial or metric). Saving services or settings marks
  that step done.
- **API:** `GET /v1/onboarding`, `PUT /v1/onboarding/:step` (done, skipped
  or null to reopen), `PUT /v1/company/services`, `PUT /v1/company/settings`.
  The browser preflight now allows PUT, which these routes and step 4's
  permission overrides use.
- **Apps:** after making a company the web goes straight to setup; web and
  mobile have services, team and settings steps with Continue and Skip.

## Rollback

`supabase/rollbacks/20261202050000_onboarding.down.sql` drops the function,
trigger, table, new company columns and enums. Saved services and settings
are lost on rollback.
