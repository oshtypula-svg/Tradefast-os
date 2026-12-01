/**
 * Working design tokens from docs/DESIGN_SYSTEM.md. These are not final brand
 * values; Phase 01 replaces them after design approval.
 */
export const colors = {
  obsidian: "#0B1019",
  mint: "#37E3B2",
  slate: "#263344",
  cloud: "#F5F7FA",
  signalBlue: "#4285FF",
  amber: "#F4AD45",
} as const;

export type ColorToken = keyof typeof colors;
