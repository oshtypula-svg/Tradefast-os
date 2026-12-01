import { palette as p } from "./palette";

/** Semantic color roles. Every component reads these, never the palette. */
export interface ThemeColors {
  /** Page background. */
  background: string;
  /** Cards, panels, sheets. */
  surface: string;
  /** Raised surfaces: menus, popovers, the active row. */
  surfaceRaised: string;
  /** Decorative dividers. Not relied on to identify a control. */
  border: string;
  /** Borders that identify a control (inputs, outlined buttons). >= 3:1. */
  borderStrong: string;
  text: string;
  textMuted: string;
  /** Primary actions (filled buttons, links, selected states). */
  primary: string;
  /** Text and icons on top of `primary`. */
  onPrimary: string;
  /** Brand accent for decoration only (never small text on light themes). */
  accent: string;
  info: string;
  success: string;
  warning: string;
  danger: string;
  /** Keyboard focus ring. >= 3:1 against background and surface. */
  focus: string;
}

export type ThemeName = "dark" | "light" | "outdoor";

export interface Theme {
  name: ThemeName;
  /** WCAG level every text pair in this theme must meet. */
  contrastLevel: "AA" | "AAA";
  /** Outdoor theme uses thicker borders for sunlight readability. */
  borderWidth: number;
  colors: ThemeColors;
}

export const darkTheme: Theme = {
  name: "dark",
  contrastLevel: "AA",
  borderWidth: 1,
  colors: {
    background: p.obsidian,
    surface: p.ink900,
    surfaceRaised: p.ink800,
    border: p.slate,
    borderStrong: p.ink500,
    text: p.cloud,
    textMuted: p.ink400,
    primary: p.mint,
    onPrimary: p.obsidian,
    accent: p.mint,
    info: p.blueBright,
    success: p.mint,
    warning: p.amber,
    danger: p.red,
    focus: p.mint,
  },
};

export const lightTheme: Theme = {
  name: "light",
  contrastLevel: "AA",
  borderWidth: 1,
  colors: {
    background: p.cloud,
    surface: p.white,
    surfaceRaised: p.white,
    border: p.ink300,
    borderStrong: p.ink500,
    text: p.obsidian,
    textMuted: p.ink700,
    primary: p.mintDark,
    onPrimary: p.white,
    accent: p.mint,
    info: p.blueDark,
    success: p.mintDark,
    warning: p.amberDark,
    danger: p.redDark,
    focus: p.blueDark,
  },
};

export const outdoorTheme: Theme = {
  name: "outdoor",
  contrastLevel: "AAA",
  borderWidth: 2,
  colors: {
    background: p.white,
    surface: p.outdoorSurface,
    surfaceRaised: p.white,
    border: p.ink500,
    borderStrong: p.obsidian,
    text: p.black,
    textMuted: p.outdoorMuted,
    primary: p.mintDeep,
    onPrimary: p.white,
    accent: p.mintDeep,
    info: p.blueDeep,
    success: p.mintDeep,
    warning: p.amberDeep,
    danger: p.redDeep,
    focus: p.blueDeep,
  },
};

export const themes: Record<ThemeName, Theme> = {
  dark: darkTheme,
  light: lightTheme,
  outdoor: outdoorTheme,
};
