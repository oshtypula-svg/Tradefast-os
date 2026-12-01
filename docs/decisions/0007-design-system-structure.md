# 0007: Design system structure and working brand

- Status: Accepted (Phase 01, step 9)
- Date: 2026-12-01

## Context

Phase 01 needed one design system for iOS, Android and web, following
docs/DESIGN_SYSTEM.md. The owner approved these defaults on 2026-12-01:
TradeFast is a working name, the font is Inter, Claude draws a working wordmark,
the theme follows the device, and light mode uses mint #0A6E55 and blue #2563EB.
The owner reviewed the three static screens and the wordmark on 2026-12-01 and
approved them ("Looks good").

## Decision

- All tokens live in `@tradefast/ui` as TypeScript: a raw palette, semantic
  color roles (`ThemeColors`), and spacing, radius, type, touch-target, motion
  and elevation scales. Apps never use raw hex values.
- Three themes: dark and light meet WCAG AA, and outdoor meets AAA with 2px
  borders. Unit tests check every text and control pair, so a color change that
  breaks contrast fails CI.
- Web reads the tokens as generated `--tf-*` CSS variables (`theme.css`); the
  device setting picks dark or light, and `data-theme` overrides it. Native
  reads the same tokens through `ThemeProvider`.
- Web and native components are separate implementations with the same names
  and props where possible (`@tradefast/ui/web`, `@tradefast/ui/native`).
  Shared web styles follow 0006.
- Money is formatted only from integer cents, and numbers use tabular figures.
- The wordmark and app icon are working marks, not a final trademark.

## Why

- One token source keeps the three apps visually consistent and makes the
  outdoor theme a token change, not a per-screen change.
- Separate web and native components fit each platform (native `<dialog>`, RN
  accessibility props) without a cross-platform abstraction layer.

## Consequences

- A new component needs a web and a native version, or a note that it is
  platform-specific (for example the data table and command palette are web only).
- A final brand (name, trademark, logo) replaces the assets in
  `packages/ui/assets/brand` and the palette; the semantic roles stay.
