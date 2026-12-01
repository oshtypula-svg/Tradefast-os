# 0001: pnpm + Turborepo TypeScript monorepo

- Status: Accepted (owner approved the Phase 00 plan on 2026-12-01)
- Date: 2026-12-01

## Context

docs/ARCHITECTURE.md calls for one TypeScript monorepo holding the mobile app,
three web apps, shared packages and the API, all on one backend.

## Decision

- pnpm workspaces (`apps/*`, `packages/*`, `services/*`) with a single lockfile.
- Turborepo runs `lint`, `typecheck`, `test` and `build` across workspaces with caching.
- Internal packages are source-only TypeScript (`exports: ./src/index.ts`), so no
  package build step is needed. Apps compile them (`transpilePackages` in Next.js,
  Metro in Expo).
- One shared `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`), one flat ESLint config, Prettier.
- Vitest for unit tests next to the code; Playwright for end-to-end tests from Phase 02.
- pnpm blocks dependency install scripts by default; allowed ones are listed in
  `pnpm-workspace.yaml` (`allowBuilds`).
- License: proprietary (`UNLICENSED`), no open-source license.

## Consequences

- One `pnpm check` command runs the full gate locally and in CI.
- Adding a workspace means adding the same four scripts.
