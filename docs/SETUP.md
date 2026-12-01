# Local setup

Everything runs locally. No cloud accounts or paid services are needed.

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 24 LTS (see `.nvmrc`) | `nvm use` or `fnm use` |
| pnpm | 12.25.1 | `corepack enable` picks it up from `package.json` |
| Docker | Any recent version | Only for the local Supabase stack |
| Git | 2.40+ | |

For native mobile builds later: Xcode on a Mac (iOS) and Android Studio with
JDK 17+ (Android). Phase 00 does not need them.

## First run

```sh
git clone <repo-url> tradefast-os
cd tradefast-os
corepack enable
pnpm install
pnpm check          # format, lint, typecheck, test, build
```

## Running things

| What | Command | URL |
| --- | --- | --- |
| Owner/office web app | `pnpm --filter @tradefast/web dev` | http://localhost:3000 |
| Customer portal | `pnpm --filter @tradefast/customer-portal dev` | http://localhost:3001 |
| Platform admin | `pnpm --filter @tradefast/platform-admin dev` | http://localhost:3002 |
| Mobile app (Expo) | `pnpm --filter @tradefast/mobile dev` | Expo dev server; press `w` for web |
| API (Worker) | `pnpm --filter @tradefast/api dev` | http://localhost:8787/health |
| Database | `pnpm db:start` / `pnpm db:stop` | Studio at http://127.0.0.1:54323 |
| Database tests | `pnpm db:test` | pgTAP tests in `supabase/tests/` |
| Rollback check | `pnpm db:rollback-test` | Rolls back every migration, re-applies, re-tests. Wipes local data. |
| API smoke test | `bash scripts/api-smoke.sh` | Needs the database and `wrangler dev` running and `SUPABASE_PUBLISHABLE_KEY` set. Confirms accounts with codes from Mailpit. |
| Web sign-in browser test | `node scripts/e2e/web-auth.cjs <dir>` | Needs the database and the web app on port 3000 (`next start`) |
| Web company browser test | `node scripts/e2e/web-companies.cjs <dir>` | Needs the database, the API (`wrangler dev`) and the web app on port 3000 |
| Team invite browser tests | `node scripts/e2e/web-team.cjs <dir>` and `node scripts/e2e/mobile-team.cjs <dir>` | Need the database, the API with `MAIL_API_URL` set to Mailpit (see `.dev.vars.example`), the web app on port 3000 and, for mobile, the export on port 8082 |
| Web security browser test | `node scripts/e2e/web-security.cjs <dir>` | Needs the database, the API and the web app on port 3000. Reads app codes with `scripts/e2e/totp.cjs`. |
| Other sign-in browser test | `node scripts/e2e/web-other-sign-in.cjs <dir> off` (or `on`) | `off`: the normal web app. `on`: web app started with `AUTH_EXTRA_METHODS=apple,google,passkey` and the mobile export built with `EXPO_PUBLIC_AUTH_EXTRA_METHODS=google,passkey`. Uses Chromium's virtual passkey device. |
| Mobile sign-in browser test | `node scripts/e2e/mobile-auth.cjs <dir>` | Needs the database, the API and the Expo web export served on port 8082 |
| Web security headers | `node scripts/e2e/web-headers.cjs` | Needs the web app on port 3000 |
| Cross-company browser test | `node scripts/e2e/cross-company.cjs <dir>` | Needs the database, the API, the web app and the mobile export; `SUPABASE_PUBLISHABLE_KEY` set for the Data API checks |
| Themes and accessibility | `node scripts/e2e/a11y-themes.cjs <dir>` | axe on every Phase 02 screen: web in light, dark and outdoor; mobile in light and dark |
| Every browser test | `pnpm e2e [dir]` | Runs the API smoke test and all browser tests above (other sign-in in its `off` mode) and fails on any failed check |
| Fresh database | `pnpm db:reset` | Re-runs all migrations. Wipes local data. |

`pnpm db:start` prints local keys. Copy the ones you need into untracked
`.env.local` files (see each app's `.env.example`) or `services/api/.dev.vars`
(see `.dev.vars.example`). Never commit real values.

Invite emails: locally the API hands them to Mailpit's send API
(`MAIL_API_URL`), so they appear at http://127.0.0.1:54324 and nothing leaves
the machine. Without `MAIL_API_URL`, invites still work: the team screen
shows the link to share. A real email provider for hosted use needs owner
approval (decision 0014).

## Turning on Apple, Google and passkeys

These are built but off (decision 0011). Each needs two switches: the Auth
server (`supabase/config.jsonc` locally, the project's Auth settings when
hosted) and the apps (`AUTH_EXTRA_METHODS` for web, read at run time;
`EXPO_PUBLIC_AUTH_EXTRA_METHODS` for mobile, read at build time).

| Method | What Alex needs first | Then |
| --- | --- | --- |
| Google | A Google Cloud project with an OAuth client (web, iOS, Android) | Set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `..._SECRET`, set `auth.external.google.enabled` to true, add `google` to the apps' lists. |
| Apple | An Apple Developer account ($99 a year), a Services ID and a key | Set `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID` (Services ID and bundle id) and `..._SECRET`, set `auth.external.apple.enabled` to true, set `ios.usesAppleSignIn` in `apps/mobile/app.json`, add `apple` to the apps' lists. |
| Passkeys | A real domain for hosted setups | Locally the Auth server already allows passkeys for `localhost`; open the web app at http://localhost:3000 and add `passkey` to `AUTH_EXTRA_METHODS`. Hosted: set `auth.webauthn.rp_id` and `rp_origins` to the domain. Native iOS and Android passkeys also need the domain linked to the app (associated domains, asset links) and are not built yet. |

Never commit client secrets; they go in environment variables only.

## Individual checks

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @tradefast/api test   # one workspace
```
