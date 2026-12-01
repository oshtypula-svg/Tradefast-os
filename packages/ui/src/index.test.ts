import { describe, expect, it } from "vitest";
import { colors } from "./index";

describe("@tradefast/ui tokens", () => {
  it("defines every working brand color as a hex value", () => {
    for (const value of Object.values(colors)) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
