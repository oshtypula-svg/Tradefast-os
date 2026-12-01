# 0006: Plain CSS with theme variables for shared web components

- Status: Accepted (Phase 01, step 4)
- Date: 2026-12-01

## Context

The Phase 01 plan proposed styling the shared web components with Tailwind CSS 4.
The components live in `packages/ui` and are used by three Next.js apps.

## Decision

Shared web components use one plain stylesheet, `@tradefast/ui/components.css`,
with `tf-` class names. Every value comes from the `--tf-*` variables in
`theme.css`. Tailwind is not installed yet.

## Why

- Each app would otherwise need Tailwind configured to scan `packages/ui`, and
  any mismatch silently drops styles.
- Plain CSS variables switch all three themes with one `data-theme` attribute and
  no build step.
- The component CSS is about 600 lines and changes rarely.

## Consequences

- Apps can still add Tailwind later for page layout; it would read the same
  `--tf-*` variables.
- Component styles are not tree-shaken; the whole file is about 13 KB before gzip.
