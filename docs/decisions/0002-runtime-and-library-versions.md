# 0002: Runtime and library versions

- Status: Accepted
- Date: 2026-12-01

Latest stable releases on npm on 2026-12-01, pinned exactly (Expo-managed
modules use the ranges Expo SDK 58 specifies).

| Area                                  | Version                   | Why                                                                                                                  |
| ------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Node.js                               | 24 LTS (24.23.0 tested)   | Supported by Expo 58 (`^24.3.0`). Node 26 is the newer LTS; move once Wrangler and Expo tooling are confirmed on it. |
| pnpm                                  | 12.25.1                   | Latest.                                                                                                              |
| Turborepo                             | 2.11.13                   | Latest.                                                                                                              |
| TypeScript                            | 6.0.3                     | typescript-eslint 8.74 supports `<6.1.0`, so TypeScript 7 would break linting. Revisit when it is supported.         |
| Expo SDK / Expo Router                | 58.1.0 / ~58.0.33         | Latest SDK.                                                                                                          |
| React Native                          | 0.88.1                    | Pinned by Expo 58.                                                                                                   |
| React / React DOM                     | 19.3.0                    | Pinned by Expo 58; Next.js apps use the same version so shared UI has one React.                                     |
| Next.js                               | 16.4.6                    | Latest.                                                                                                              |
| Wrangler                              | 4.169.1                   | Latest.                                                                                                              |
| Supabase CLI                          | 3.4.0                     | Latest; local stack runs Postgres 17.                                                                                |
| Zod                                   | 4.6.7                     | Shared validation.                                                                                                   |
| Vitest                                | 5.1.2                     | Unit tests.                                                                                                          |
| ESLint / typescript-eslint / Prettier | 10.16.0 / 8.74.0 / 3.10.1 | Latest.                                                                                                              |

Not installed yet, added in their phases after approval: Stripe, Sentry,
Playwright, Tailwind CSS, the offline database driver (see 0004).
