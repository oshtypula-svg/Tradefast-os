# 0019: CSV import framework

- Status: Accepted (Phase 03 step 8; built with the plan's defaults)
- Date: 2026-12-01

## Context

Companies arrive with spreadsheets: their team, then customers, equipment
and a pricebook. The plan asks for one framework (upload a CSV, map
columns, preview with row errors, run once even if retried, keep a
history), used first for team invites and later by Phases 04 and 05.

## Decision

- **The file stays in the browser.** The web app reads the CSV
  (`parseCsv`: quotes, doubled quotes, line breaks in cells, CRLF, comma,
  semicolon or tab, byte-order mark), matches columns by name
  (`guessMapping`), lets the person change the matching, and previews every
  row with its problem. Only mapped rows are sent; no file is stored.
- **The server decides.** `POST /v1/imports` checks every row again with
  the same shared rules (`checkImportRows` in `@tradefast/validation`), then
  makes each record through the normal path (team invites through
  `create_invite`, so seats, role limits and duplicates are checked as for
  a single invite). Rows the database refuses are recorded with a reason.
- **Once, even if retried.** A run is keyed by the person's request key
  (`Idempotency-Key`); a retry of a finished run returns it unchanged. Each
  row's record uses its own key derived from the run key and line number, so
  re-running a run that stopped part way doesn't make anything twice.
- **History:** `import_runs` keeps the kind, file name, counts and up to
  500 refused lines with who ran it and when. It is written only through
  `start_import_run` and `finish_import_run`, readable with `data.import`,
  and audited.
- **Who:** `data.import` (owners and office managers by default) plus the
  permission to make the records (`team.invite` for invites).
- **Limits:** files up to 1 MB; 100 rows per team invite run (each sends
  an email).
- **Apps:** web Imports page (history, new import, run details), linked
  from Settings, the Team page and the onboarding import step, which is now
  shown. The phone's import step explains that files are imported on the
  web for now.

## Later

- Customers and equipment (Phase 04) and the pricebook (Phase 05) add a
  field list, a row checker and a record maker each.
- **Proposal, needs approval:** large imports should run in the background
  (for example Cloudflare Queues) because a single Worker request has a
  sub-request limit in production. Today's runs work in one request, which
  fits the row limits above. No paid service is used.
- Importing from the phone (file picker) is planned, not built.

## Rollback

`supabase/rollbacks/20261202070000_imports.down.sql` drops the functions,
table and types. Records already imported (invites) stay.
