/** Spacing on a 4px grid. Values are px on web and points on mobile. */
export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radius = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
} as const;

/**
 * Type scale. Sizes are the base at 100% text size; both platforms scale
 * them with the user's system text setting.
 */
export const typography = {
  fontFamily: {
    sans: "Inter",
    mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
  },
  /** Money, quantities and times use tabular figures so columns line up. */
  numericFeature: "tnum",
  size: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 20,
    "2xl": 24,
    "3xl": 30,
    "4xl": 36,
  },
  lineHeight: {
    tight: 1.2,
    normal: 1.5,
  },
  weight: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
} as const;

/** Minimum touch targets (points). Field actions are larger for gloves. */
export const touchTarget = {
  min: 44,
  field: 56,
} as const;

export const motion = {
  duration: { fast: 120, normal: 200, slow: 320 },
  easing: {
    standard: "cubic-bezier(0.2, 0, 0, 1)",
    exit: "cubic-bezier(0.4, 0, 1, 1)",
  },
} as const;

export const elevation = {
  0: "none",
  1: "0 1px 2px rgb(0 0 0 / 0.12)",
  2: "0 4px 12px rgb(0 0 0 / 0.16)",
  3: "0 12px 32px rgb(0 0 0 / 0.24)",
} as const;
