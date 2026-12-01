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
| Web security browser test | `node scripts/e2e/web-security.cjs <dir>` | Needs the database, the API and the web app on port 3000. Reads app codes with `scripts/e2e/totp.cjs`. |
| Mobile sign-in browser test | `node scripts/e2e/mobile-auth.cjs <dir>` | Needs the database, the API and the Expo web export served on port 8082 |
| Fresh database | `pnpm db:reset` | Re-runs all migrations. Wipes local data. |

`pnpm db:start` prints local keys. Copy the ones you need into untracked
`.env.local` files (see each app's `.env.example`) or `services/api/.dev.vars`
(see `.dev.vars.example`). Never commit real values.

## Individual checks

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @tradefast/api test   # one workspace
```
