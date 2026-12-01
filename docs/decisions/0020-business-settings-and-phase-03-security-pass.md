# 0020: Business settings and the Phase 03 security pass

- Status: Accepted (Phase 03 step 9; built with the plan's defaults)
- Date: 2026-12-01

## Context

The Phase 03 plan ends with company settings that later phases read
(business hours for scheduling, a tax label and default rate for estimates
and invoices, currency and date format for every document) and a security
pass over everything Phase 03 added: permissions, team, invites, custom
roles, onboarding, workspaces and imports.

## Decision

- **Settings live on `companies`.** New columns: `business_hours` (jsonb,
  seven days Sunday first, each closed or open before close; checked by a
  trigger so a bad shape can't be stored), `tax_label`,
  `default_tax_rate_bp` (basis points, 0 to 10000, null for none),
  `tax_registration`, `prices_include_tax`, `currency` (USD, CAD, MXN, EUR,
  GBP, AUD), `date_format` (mdy, dmy, ymd) and `week_starts_on` (Sunday or
  Monday). Rates are whole basis points so money maths stays exact.
- **Who:** any member can read them (`GET /v1/company/business-settings`),
  because documents and schedules need them; only `company.edit` can change
  them (`PUT`). The database enforces the same through column grants and
  the existing company update policy, and the audit trigger records each
  change.
- **No made-up rates.** TradeFast never fills in a tax rate. The company
  enters its own; real tax lookup by address is a later integration that
  needs approval (paid service).
- **Suggested hours:** until a company saves hours, the web form suggests
  weekdays 08:00 to 17:00. Nothing is stored until they save.
- **Web:** Settings, Business settings. People without `company.edit` see
  the same form, read-only.

## Security pass

- `supabase/tests/phase03_isolation.test.sql` (38 tests): the owner of one
  company, with every permission there, cannot read another company's
  custom roles, role permissions, per-person overrides, plan and seats,
  invites, onboarding, import runs, memberships (with interface modes) or
  business settings, cannot call any Phase 03 function against it, and
  cannot change it through the Data API; the other company's rows are
  checked unchanged afterwards.
- API permission matrix: every role template against 15 Phase 03 routes;
  each answers 403 exactly when the template lacks the permission.
- Browser cross-company test: with another company's id, the onboarding,
  workspace, imports and business settings endpoints all answer 404.
- Accessibility: Settings, Business settings and the import page pass axe
  in light, dark and outdoor themes. The pass found plain links in page
  content using the browser's blue, which failed contrast in dark; they now
  use the theme's primary colour.

## Not built yet (kept in scope)

- Editing business settings on the phone (it reads them through the same
  API when later phases need them).
- Tax by address, several tax rates per company, and holiday closures:
  Phases 05, 06 and 08 extend these settings.

## Rollback

`supabase/rollbacks/20261202080000_company_settings.down.sql` drops the
columns, trigger and type. The web page and API route have no stored
state of their own.
