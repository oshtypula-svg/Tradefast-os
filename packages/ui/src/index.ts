export * from "./tokens";

import { palette } from "./tokens/palette";

/**
 * Brand colors kept for the Phase 00 placeholder screens.
 * @deprecated Use theme roles from `themes` instead.
 */
export const colors = {
  obsidian: palette.obsidian,
  mint: palette.mint,
  slate: palette.slate,
  cloud: palette.cloud,
  signalBlue: palette.signalBlue,
  amber: palette.amber,
} as const;

export type ColorToken = keyof typeof colors;
export * from "./format";
