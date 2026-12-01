# Design system: what is built

Phase 01 implementation notes. The baseline requirements stay in
DESIGN_SYSTEM.md; this file records what exists today and what is still open.
Decisions: docs/decisions/0006 and 0007.

## Where things are

| What | Where |
| --- | --- |
| Palette, themes, scales | `packages/ui/src/tokens/` |
| Contrast checks | `packages/ui/src/tokens/contrast.ts` and its tests |
| Web CSS variables (generated) | `packages/ui/styles/theme.css` (`pnpm --filter @tradefast/ui generate`) |
| Web component styles | `packages/ui/styles/components.css` |
| Web components | `packages/ui/src/web/` |
| Native components | `packages/ui/src/native/` |
| Number and money formatting | `packages/ui/src/format.ts` |
| Working wordmark and icon | `packages/ui/assets/brand/` |
| Web style guide | `apps/web` at `/styleguide` |
| Mobile style guide | `apps/mobile`, More tab, "Open style guide" |

## Components

- Web: Button, IconButton, Spinner, Skeleton, EmptyState, ErrorState,
  OfflineBanner, TextField, Select, Checkbox, Switch, Card, Badge, Avatar,
  ListRow, Money, Quantity, VisuallyHidden, Dialog (and sheet), ToastRegion,
  Tabs, DataTable, AppShell (collapsible sidebar, mobile drawer),
  CommandPalette (Ctrl/Cmd+K), PageHeader, StatTile, Panel.
- Native: ThemeProvider, Text, Button (including the 56px field size),
  TextField, Switch, Checkbox, Card, Badge, Avatar, ListRow, Money,
  feedback states, FieldActionBar, MyWorkHeader.

## Screens (design only, sample data)

- Web owner dashboard: `apps/web` at `/`.
- Web estimate builder with Good/Better/Best: `/estimates/sample`.
- Mobile My Work and technician current job: `apps/mobile` tabs and `/job`.
- Every other navigation entry shows a placeholder naming the phase that builds it.

## Accessibility checks

- Unit tests run axe-core on rendered components (contrast is checked by the
  token tests instead, because jsdom cannot compute it).
- Manual runs of axe-core in Chromium, including contrast, found 0 violations
  on the web style guide, shell, dashboard and estimate in all three themes,
  and on the mobile job screen in light and dark. The Expo web tab bar triggers
  the best-practice `region` rule, which does not apply on native.
- Touch targets are at least 44px, and 56px for primary field actions.

## Open items

- Not tested on native iOS or Android devices, only the web export.
- The mobile theme choice is not saved between launches yet (needs storage,
  planned with offline sync in Phase 07).
- The React Native Switch renders at 20px tall on web; native sizes are correct.
- Customization of the sidebar and dashboard widgets is a later phase.
- PDF templates, customer portal branding and onboarding screens are built in
  their own phases.
