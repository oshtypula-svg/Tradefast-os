#!/usr/bin/env bash
# Checks every rollback in supabase/rollbacks: roll back the newest migration
# first, down to the oldest, then re-apply them all and run the database tests.
# Needs the local stack running (`pnpm db:start`). Destroys local data.
set -euo pipefail
cd "$(dirname "$0")/.."

container="supabase_db_tradefast-os"
psql() { docker exec -i "$container" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }

pnpm exec supabase db reset >/dev/null

mapfile -t downs < <(ls -r supabase/rollbacks/*.down.sql)
for down in "${downs[@]}"; do
  echo "rollback: $down"
  psql < "$down"
done

# Nothing of ours may be left behind.
leftover=$(psql -tA <<'SQL'
select count(*) from pg_namespace where nspname in ('audit', 'private');
SQL
)
if [ "$leftover" != "0" ]; then
  echo "rollback left schemas behind" >&2
  exit 1
fi

for up in supabase/migrations/*.sql; do
  echo "re-apply: $up"
  psql < "$up"
done

pnpm exec supabase test db
