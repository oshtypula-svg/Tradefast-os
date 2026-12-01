# Row-level security policies

Policies live in the migration that creates their table (see
`supabase/migrations/`). Rules every tenant table follows are in
docs/decisions/0008-tenant-data-model-and-security.md.

Tests for policies live in `supabase/tests/` and run with `pnpm db:test`.
