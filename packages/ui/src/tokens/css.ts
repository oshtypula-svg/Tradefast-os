import type { Theme, ThemeColors } from "./themes";

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/** CSS custom properties for one theme, e.g. `--tf-color-text-muted`. */
export function themeToCssVariables(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [role, value] of Object.entries(theme.colors) as [keyof ThemeColors, string][]) {
    vars[`--tf-color-${kebab(role)}`] = value;
  }
  vars["--tf-border-width"] = `${theme.borderWidth}px`;
  return vars;
}

/** A stylesheet block that applies a theme under a selector. */
export function themeToCss(theme: Theme, selector: string): string {
  const body = Object.entries(themeToCssVariables(theme))
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n");
  return `${selector} {\n${body}\n}`;
}
