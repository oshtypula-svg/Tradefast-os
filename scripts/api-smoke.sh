#!/usr/bin/env bash
# End-to-end check of the API against the local stack, with real sign-ins.
# Needs `pnpm db:start` and `pnpm --filter @tradefast/api dev` (port 8787).
# Creates two fictional accounts and companies in the local database.
set -euo pipefail

AUTH=${SUPABASE_URL:-http://127.0.0.1:54321}
API=${API_URL:-http://127.0.0.1:8787}
PK=${SUPABASE_PUBLISHABLE_KEY:?set SUPABASE_PUBLISHABLE_KEY (printed by pnpm db:start)}
fail=0

signup() {
  curl -sf -X POST "$AUTH/auth/v1/signup" -H "apikey: $PK" -H "content-type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"long-test-password-1\"}" |
    node -e 'process.stdin.on("data",d=>process.stdout.write(JSON.parse(d).access_token))'
}
company() {
  curl -sf -X POST "$AUTH/rest/v1/rpc/create_company" -H "apikey: $PK" -H "authorization: Bearer $1" \
    -H "content-type: application/json" \
    -d "{\"company_name\":\"$2\",\"company_time_zone\":\"UTC\",\"company_categories\":[\"commercial\"]}" | tr -d '"'
}
expect() { # name, expected status, curl args...
  local name=$1 want=$2; shift 2
  local got; got=$(curl -s -o /dev/null -w "%{http_code}" "$@")
  if [ "$got" = "$want" ]; then echo "ok   $name ($got)"; else echo "FAIL $name (got $got, want $want)"; fail=1; fi
}

run=$RANDOM
TA=$(signup "smoke-a-$run@example.test"); TB=$(signup "smoke-b-$run@example.test")
NORTH=$(company "$TA" "North Air $run"); SOUTH=$(company "$TB" "South Heat $run")

expect "health" 200 "$API/health"
expect "me without a token" 401 "$API/v1/me"
expect "me with a token" 200 "$API/v1/me" -H "authorization: Bearer $TA"
expect "own company" 200 "$API/v1/company" -H "authorization: Bearer $TA" -H "x-company-id: $NORTH"
expect "other company" 404 "$API/v1/company" -H "authorization: Bearer $TA" -H "x-company-id: $SOUTH"
expect "other company, other way" 404 "$API/v1/company" -H "authorization: Bearer $TB" -H "x-company-id: $NORTH"
expect "no company id" 400 "$API/v1/company" -H "authorization: Bearer $TA"
expect "garbage token" 401 "$API/v1/me" -H "authorization: Bearer a.b.c"
exit $fail
