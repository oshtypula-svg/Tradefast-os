import { describe, expect, it } from "vitest";
import { themeToCss, themeToCssVariables } from "./css";
import { darkTheme, outdoorTheme, themes } from "./themes";

describe("themeToCssVariables", () => {
  it("emits one variable per color role plus border width", () => {
    const vars = themeToCssVariables(darkTheme);
    expect(vars["--tf-color-text-muted"]).toBe(darkTheme.colors.textMuted);
    expect(vars["--tf-color-on-primary"]).toBe(darkTheme.colors.onPrimary);
    expect(vars["--tf-border-width"]).toBe("1px");
    expect(Object.keys(vars)).toHaveLength(Object.keys(darkTheme.colors).length + 1);
  });

  it("gives every theme the same variable names", () => {
    const names = Object.values(themes).map((t) => Object.keys(themeToCssVariables(t)).sort());
    for (const n of names) expect(n).toEqual(names[0]);
  });

  it("renders a stylesheet block", () => {
    const css = themeToCss(outdoorTheme, '[data-theme="outdoor"]');
    expect(css).toContain('[data-theme="outdoor"] {');
    expect(css).toContain("--tf-border-width: 2px;");
  });
});
