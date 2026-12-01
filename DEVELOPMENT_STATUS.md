# Development status

Phase 00 implemented on branch `phase-00/foundation`, awaiting owner review.
Phases 01 to 19 not started. No features, database tables, hosted
infrastructure or paid services exist.

- [x] Phase 00: Foundation and documentation (awaiting review)
- [ ] Phase 01: Brand and design system
- [ ] Phase 02: Authentication and company accounts
- [ ] Phase 03: Permissions onboarding workspaces
- [ ] Phase 04: CRM and equipment
- [ ] Phase 05: Estimates proposals pricebook
- [ ] Phase 06: Scheduling dispatch
- [ ] Phase 07: Jobs field operations
- [ ] Phase 08: Invoices payments
- [ ] Phase 09: Employees time tracking
- [ ] Phase 10: Job costing construction
- [ ] Phase 11: Inventory purchasing
- [ ] Phase 12: Customer portal memberships
- [ ] Phase 13: Financial management
- [ ] Phase 14: HVAC technical AI
- [ ] Phase 15: HVAC engineering
- [ ] Phase 16: Marketing SEO
- [ ] Phase 17: AI manager automation
- [ ] Phase 18: Subscriptions platform administration
- [ ] Phase 19: Production testing commercial launch

## Log

### 2026-12-01: Phase 00 foundation

- Scope: owner approved the Phase 00 plan and full product scope (no MVP
  narrowing). Baseline kit committed unchanged. Added the pnpm + Turborepo
  monorepo with 4 apps, 11 packages and 5 services as empty shells, local
  Supabase and Wrangler config, `.env.example` files, GitHub Actions CI with a
  gitleaks secret scan, decision records 0001 to 0005, and docs/SETUP.md.
- Environment: Linux cloud workspace, Node 24.23.0, pnpm 12.25.1, Docker 29.9.3.
- Tests run and results:
  - `pnpm install`: passed, lockfile committed.
  - `pnpm format:check`, `pnpm lint`, `pnpm typecheck`: passed, 19 of 19 workspaces.
  - `pnpm test`: passed, 19 workspaces, 21 tests.
  - `pnpm build`: passed. 3 Next.js apps built, Expo web export built, Worker
    bundled (`wrangler deploy --dry-run`, nothing deployed).
  - `wrangler dev`: `GET /health` returned `{"status":"ok","service":"tradefast-api"}`.
  - `next start` (web) and the Expo web export served and rendered their
    placeholder screens in headless Chromium.
  - `supabase start` and `supabase db reset`: local stack ran on Postgres 17.12.
- Not tested: native iOS and Android builds (no Mac or Expo EAS account),
  the CI workflow itself (runs on the first pull request), gitleaks (runs in CI
  only), Expo dev server on a device.
- Blockers: none for Phase 00 review.
- Next proposed task: Phase 01 (brand and design system) planning, after owner
  approval of Phase 00. Open decisions are in docs/OPEN_DECISIONS.md and
  docs/decisions/0004 and 0005.
