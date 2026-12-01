import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildThemeStylesheet } from "./stylesheet";

describe("theme stylesheet", () => {
  it("matches the committed styles/theme.css (run `pnpm generate` if this fails)", () => {
    const committed = readFileSync(join(import.meta.dirname, "../../styles/theme.css"), "utf8");
    expect(committed).toBe(buildThemeStylesheet());
  });

  it("defines all three themes and the device default", () => {
    const css = buildThemeStylesheet();
    expect(css).toContain(':root[data-theme="outdoor"]');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("@media (prefers-color-scheme: dark)");
    expect(css).toContain("font-variant-numeric: tabular-nums");
  });
});
