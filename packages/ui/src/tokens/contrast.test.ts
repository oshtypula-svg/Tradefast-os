import { describe, expect, it } from "vitest";
import { contrastMinimum, contrastRatio } from "./contrast";
import { themes, type ThemeColors } from "./themes";

describe("contrastRatio", () => {
  it("matches known WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    // Order of arguments does not matter.
    expect(contrastRatio("#37E3B2", "#0B1019")).toBeCloseTo(contrastRatio("#0B1019", "#37E3B2"));
  });

  it("rejects colors that are not #RRGGBB", () => {
    expect(() => contrastRatio("mint", "#FFFFFF")).toThrow();
  });
});

const backgrounds: (keyof ThemeColors)[] = ["background", "surface", "surfaceRaised"];
const textRoles: (keyof ThemeColors)[] = [
  "text",
  "textMuted",
  "primary",
  "info",
  "success",
  "warning",
  "danger",
];
const uiRoles: (keyof ThemeColors)[] = ["borderStrong", "focus"];

describe.each(Object.values(themes))("$name theme contrast", (theme) => {
  const min = contrastMinimum[theme.contrastLevel];
  const c = theme.colors;

  for (const fg of textRoles) {
    for (const bg of backgrounds) {
      it(`${fg} text on ${bg} meets ${theme.contrastLevel} (${min.text}:1)`, () => {
        expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(min.text);
      });
    }
  }

  it(`onPrimary text on primary meets ${theme.contrastLevel}`, () => {
    expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(min.text);
  });

  for (const ui of uiRoles) {
    for (const bg of backgrounds) {
      it(`${ui} on ${bg} meets non-text minimum (${min.ui}:1)`, () => {
        expect(contrastRatio(c[ui], c[bg])).toBeGreaterThanOrEqual(min.ui);
      });
    }
  }
});
