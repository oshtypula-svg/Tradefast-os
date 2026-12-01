/**
 * Raw brand palette. Screens never use these directly: they use the semantic
 * theme roles in ./themes.ts so light, dark and outdoor stay consistent.
 *
 * Brand values come from docs/DESIGN_SYSTEM.md (working, not final).
 * Light-mode and outdoor shades were added in Phase 01 to meet WCAG contrast.
 */
export const palette = {
  // Brand (docs/DESIGN_SYSTEM.md)
  obsidian: "#0B1019",
  mint: "#37E3B2",
  slate: "#263344",
  cloud: "#F5F7FA",
  signalBlue: "#4285FF",
  amber: "#F4AD45",

  // Neutrals
  white: "#FFFFFF",
  black: "#000000",
  ink900: "#121A27",
  ink800: "#1A2433",
  ink600: "#3A4A60",
  ink500: "#6B7A90",
  ink400: "#A3AEBF",
  ink300: "#D5DBE3",
  ink200: "#E6EAF0",
  ink700: "#4A5568",
  outdoorSurface: "#F2F4F7",
  outdoorMuted: "#1F2937",

  // Accessible shades for light and outdoor themes
  mintDark: "#0A6E55",
  mintDeep: "#064E3B",
  mintTint: "#DDF8EF",
  blueBright: "#6FA3FF",
  blueDark: "#2563EB",
  blueDeep: "#1E3A8A",
  amberDark: "#8A5300",
  amberDeep: "#5C3A00",
  red: "#FF7A7A",
  redDark: "#C62828",
  redDeep: "#7F1D1D",
} as const;

export type PaletteColor = keyof typeof palette;
