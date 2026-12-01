#!/usr/bin/env bash
# End-to-end check of the API against the local stack, with real sign-ins.
# Needs `pnpm db:start` and `pnpm --filter @tradefast/api dev` (port 8787).
# Creates fictional accounts and companies in the local database and reads
# their confirmation codes from the local Mailpit inbox.
set -euo pipefail

AUTH=${SUPABASE_URL:-http://127.0.0.1:54321}
MAIL=${MAILPIT_URL:-http://127.0.0.1:54324}
API=${API_URL:-http://127.0.0.1:8787}
PK=${SUPABASE_PUBLISHABLE_KEY:?set SUPABASE_PUBLISHABLE_KEY (printed by pnpm db:start)}
fail=0

signup() { # email -> access token, after confirming with the emailed code
  curl -sf -X POST "$AUTH/auth/v1/signup" -H "apikey: $PK" -H "content-type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"long-test-password-1\"}" >/dev/null
  local code=""
  for _ in $(seq 30); do
    code=$(curl -sf "$MAIL/api/v1/search?query=to:$1" | node -e '
      let d="";process.stdin.on("data",c=>d+=c).on("end",async()=>{
        const m=(JSON.parse(d).messages||[])[0]; if(!m) return;
        const full=await (await fetch(process.argv[1]+"/api/v1/message/"+m.ID)).json();
        process.stdout.write((/letter-spacing:4px">(\d{6})</.exec(full.HTML)||[])[1]||"");
      })' "$MAIL")
    [ -n "$code" ] && break
    sleep 0.5
  done
  curl -sf -X POST "$AUTH/auth/v1/verify" -H "apikey: $PK" -H "content-type: application/json" \
    -d "{\"type\":\"email\",\"email\":\"$1\",\"token\":\"$code\"}" |
    node -e 'process.stdin.on("data",d=>process.stdout.write(JSON.parse(d).access_token))'
}
company() { # token, name, idempotency key -> company id, created through the API
  curl -sf -X POST "$API/v1/companies" -H "authorization: Bearer $1" \
    -H "content-type: application/json" -H "idempotency-key: $3" \
    -d "{\"name\":\"$2\",\"timeZone\":\"UTC\",\"categories\":[\"commercial\"]}" |
    node -e 'process.stdin.on("data",d=>process.stdout.write(JSON.parse(d).company.id))'
}
expect() { # name, expected status, curl args...
  local name=$1 want=$2; shift 2
  local got; got=$(curl -s -o /dev/null -w "%{http_code}" "$@")
  if [ "$got" = "$want" ]; then echo "ok   $name ($got)"; else echo "FAIL $name (got $got, want $want)"; fail=1; fi
}

run=$RANDOM
TA=$(signup "smoke-a-$run@example.test"); TB=$(signup "smoke-b-$run@example.test")
KEY=$(node -e 'console.log(crypto.randomUUID())')
NORTH=$(company "$TA" "North Air $run" "$KEY"); SOUTH=$(company "$TB" "South Heat $run" "$(node -e 'console.log(crypto.randomUUID())')")
AGAIN=$(company "$TA" "North Air $run" "$KEY")
if [ "$AGAIN" = "$NORTH" ]; then echo "ok   retried create returns the same company"; else echo "FAIL retried create made a second company"; fail=1; fi
PROFILE='{"name":"North Air '$run'","timeZone":"America/Chicago","categories":["commercial","installation"],"countryCode":"US","city":"Duluth"}' 

expect "health" 200 "$API/health"
expect "me without a token" 401 "$API/v1/me"
expect "me with a token" 200 "$API/v1/me" -H "authorization: Bearer $TA"
expect "own company" 200 "$API/v1/company" -H "authorization: Bearer $TA" -H "x-company-id: $NORTH"
expect "other company" 404 "$API/v1/company" -H "authorization: Bearer $TA" -H "x-company-id: $SOUTH"
expect "other company, other way" 404 "$API/v1/company" -H "authorization: Bearer $TB" -H "x-company-id: $NORTH"
expect "no company id" 400 "$API/v1/company" -H "authorization: Bearer $TA"
expect "garbage token" 401 "$API/v1/me" -H "authorization: Bearer a.b.c"
expect "create without a key" 400 -X POST "$API/v1/companies" -H "authorization: Bearer $TA" \
  -H "content-type: application/json" -d '{"name":"x","timeZone":"UTC","categories":["commercial"]}'
expect "create with bad fields" 422 -X POST "$API/v1/companies" -H "authorization: Bearer $TA" \
  -H "content-type: application/json" -H "idempotency-key: $(node -e 'console.log(crypto.randomUUID())')" -d '{"name":""}'
expect "edit own company" 200 -X PATCH "$API/v1/company" -H "authorization: Bearer $TA" \
  -H "x-company-id: $NORTH" -H "content-type: application/json" -d "$PROFILE"
expect "edit other company" 404 -X PATCH "$API/v1/company" -H "authorization: Bearer $TB" \
  -H "x-company-id: $NORTH" -H "content-type: application/json" -d "$PROFILE"
exit $fail
