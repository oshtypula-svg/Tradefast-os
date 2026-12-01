import { describe, expect, it } from "vitest";
import { colors, palette } from "./index";

describe("@tradefast/ui exports", () => {
  it("keeps the legacy brand colors in sync with the palette", () => {
    for (const [name, value] of Object.entries(colors)) {
      expect(palette[name as keyof typeof palette]).toBe(value);
    }
  });

  it("defines every palette color as #RRGGBB", () => {
    for (const value of Object.values(palette)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
