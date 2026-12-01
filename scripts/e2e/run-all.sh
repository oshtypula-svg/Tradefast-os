#!/usr/bin/env bash
# Runs every browser test and the API smoke test against the local stack and
# fails if any check fails. Start these first (see docs/SETUP.md):
#   pnpm db:start; wrangler dev (services/api, port 8787);
#   the web app on 127.0.0.1:3000 (next start); the mobile web export on
#   localhost:8082. SUPABASE_PUBLISHABLE_KEY must be set (pnpm db:start prints it).
# Usage: bash scripts/e2e/run-all.sh [screenshot-dir]
# The "on" run of web-other-sign-in needs the apps started with the extra
# sign-in methods turned on, so it is run by hand (see docs/SETUP.md).
set -uo pipefail
cd "$(dirname "$0")/../.."
: "${SUPABASE_PUBLISHABLE_KEY:?set SUPABASE_PUBLISHABLE_KEY (printed by pnpm db:start)}"
shots="${1:-$(mktemp -d)}"
mkdir -p "$shots"
failed=0

run() {
  local name="$1"
  shift
  local out
  out=$("$@" 2>&1)
  local status=$?
  local passed fails
  passed=$(grep -c '^ok' <<<"$out")
  fails=$(grep -c '^FAIL' <<<"$out")
  if [ $status -ne 0 ] || [ "$fails" -ne 0 ]; then
    failed=1
    echo "FAIL $name ($passed passed, $fails failed)"
    grep -E '^FAIL|ERROR' <<<"$out" | sed 's/^/     /'
  else
    echo "ok   $name ($passed passed)"
  fi
}

run "API smoke" bash scripts/api-smoke.sh
run "web headers" node scripts/e2e/web-headers.cjs
run "web sign-in" node scripts/e2e/web-auth.cjs "$shots"
run "web companies" node scripts/e2e/web-companies.cjs "$shots"
run "web team" node scripts/e2e/web-team.cjs "$shots"
run "web onboarding" node scripts/e2e/web-onboarding.cjs "$shots"
run "mobile team" node scripts/e2e/mobile-team.cjs "$shots"
run "web security" node scripts/e2e/web-security.cjs "$shots"
run "web other sign-in (off)" node scripts/e2e/web-other-sign-in.cjs "$shots" off
run "mobile sign-in" node scripts/e2e/mobile-auth.cjs "$shots"
run "cross-company" node scripts/e2e/cross-company.cjs "$shots"
run "themes and accessibility" node scripts/e2e/a11y-themes.cjs "$shots"

echo "screenshots: $shots"
exit $failed
