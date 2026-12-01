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
twostep() { # access token -> new aal2 access token, after adding an authenticator app
  local factor fid secret chal code
  factor=$(curl -sf -X POST "$AUTH/auth/v1/factors" -H "apikey: $PK" -H "authorization: Bearer $1" \
    -H "content-type: application/json" -d "{\"factor_type\":\"totp\",\"friendly_name\":\"smoke $RANDOM\"}" |
    node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const f=JSON.parse(d);console.log(f.id+" "+f.totp.secret)})')
  fid=${factor% *}
  secret=${factor#* }
  chal=$(curl -sf -X POST "$AUTH/auth/v1/factors/$fid/challenge" -H "apikey: $PK" \
    -H "authorization: Bearer $1" | node -e 'process.stdin.on("data",d=>process.stdout.write(JSON.parse(d).id))')
  code=$(node -e 'console.log(require(process.argv[1]).totp(process.argv[2]))' "$PWD/scripts/e2e/totp.cjs" "$secret")
  curl -sf -X POST "$AUTH/auth/v1/factors/$fid/verify" -H "apikey: $PK" -H "authorization: Bearer $1" \
    -H "content-type: application/json" -d "{\"challenge_id\":\"$chal\",\"code\":\"$code\"}" |
    node -e 'process.stdin.on("data",d=>process.stdout.write(JSON.parse(d).access_token))'
}
password_signin() { # email -> access token for a new session (another device)
  curl -sf -X POST "$AUTH/auth/v1/token?grant_type=password" -H "apikey: $PK" \
    -H "content-type: application/json" -d "{\"email\":\"$1\",\"password\":\"long-test-password-1\"}" |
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
expect "own company before two-step sign-in (owner)" 403 "$API/v1/company" -H "authorization: Bearer $TA" -H "x-company-id: $NORTH"
TA=$(twostep "$TA"); TB=$(twostep "$TB")
expect "own company after two-step sign-in" 200 "$API/v1/company" -H "authorization: Bearer $TA" -H "x-company-id: $NORTH"
expect "other company" 404 "$API/v1/company" -H "authorization: Bearer $TA" -H "x-company-id: $SOUTH"
expect "other company, other way" 404 "$API/v1/company" -H "authorization: Bearer $TB" -H "x-company-id: $NORTH"
expect "no company id" 400 "$API/v1/company" -H "authorization: Bearer $TA"
expect "own permissions" 200 "$API/v1/permissions" -H "authorization: Bearer $TA" -H "x-company-id: $NORTH"
expect "permissions in another company" 404 "$API/v1/permissions" -H "authorization: Bearer $TA" -H "x-company-id: $SOUTH"
perms=$(curl -s "$API/v1/permissions" -H "authorization: Bearer $TA" -H "x-company-id: $NORTH" |
  node -e 'process.stdin.on("data",d=>{const a=JSON.parse(d).access;process.stdout.write(a.role+" "+a.permissions.includes("roles.manage"))})')
if [ "$perms" = "owner true" ]; then echo "ok   the owner has every permission"; else echo "FAIL owner permissions: $perms"; fail=1; fi
expect "garbage token" 401 "$API/v1/me" -H "authorization: Bearer a.b.c"
expect "create without a key" 400 -X POST "$API/v1/companies" -H "authorization: Bearer $TA" \
  -H "content-type: application/json" -d '{"name":"x","timeZone":"UTC","categories":["commercial"]}'
expect "create with bad fields" 422 -X POST "$API/v1/companies" -H "authorization: Bearer $TA" \
  -H "content-type: application/json" -H "idempotency-key: $(node -e 'console.log(crypto.randomUUID())')" -d '{"name":""}'
expect "edit own company" 200 -X PATCH "$API/v1/company" -H "authorization: Bearer $TA" \
  -H "x-company-id: $NORTH" -H "content-type: application/json" -d "$PROFILE"
expect "edit other company" 404 -X PATCH "$API/v1/company" -H "authorization: Bearer $TB" \
  -H "x-company-id: $NORTH" -H "content-type: application/json" -d "$PROFILE"
expect "list my devices" 200 "$API/v1/sessions" -H "authorization: Bearer $TA"
# A second device signs in; the first signs it out; its unexpired token stops at once.
TA2=$(password_signin "smoke-a-$run@example.test")
expect "second device works" 200 "$API/v1/me" -H "authorization: Bearer $TA2"
SID2=$(node -e 'console.log(JSON.parse(Buffer.from(process.argv[1].split(".")[1],"base64url")).session_id)' "$TA2")
expect "another person cannot sign it out" 404 -X DELETE "$API/v1/sessions/$SID2" -H "authorization: Bearer $TB"
expect "sign the second device out" 204 -X DELETE "$API/v1/sessions/$SID2" -H "authorization: Bearer $TA"
expect "signed-out device is refused at once" 401 "$API/v1/me" -H "authorization: Bearer $TA2"
expect "signed-out device gets no data directly" 200 "$AUTH/rest/v1/companies?select=id" -H "apikey: $PK" -H "authorization: Bearer $TA2"
rows=$(curl -s "$AUTH/rest/v1/companies?select=id" -H "apikey: $PK" -H "authorization: Bearer $TA2")
if [ "$rows" = "[]" ]; then echo "ok   and the database returns no rows"; else echo "FAIL database returned $rows"; fail=1; fi
exit $fail
