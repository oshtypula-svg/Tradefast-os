# 0003: Phase 00 is local-only, with no hosted services

- Status: Accepted
- Date: 2026-12-01

## Decision

Phase 00 creates no cloud accounts and spends nothing. The API runs with
`wrangler dev`, the database with `supabase start` (Docker), and CI on GitHub
Actions' free minutes. `services/api/wrangler.toml` has no account, routes or
bindings. Hosted dev, staging and production environments are proposed in a
later phase and need owner approval.

The local Supabase config sets `auto_expose_new_tables: false`, so new tables
are not reachable through the Data API without explicit GRANTs. This follows the
deny-by-default rule in docs/SECURITY.md.

## Consequences

- Native iOS builds need a Mac or Expo EAS, plus an Apple Developer account.
  Neither is set up, so native builds are untested in Phase 00.
- Real environment values live only in untracked `.env.local` / `.dev.vars` files.
