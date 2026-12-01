import axe from "axe-core";

/**
 * Run axe on a rendered container and return violations.
 * Color contrast is skipped here because jsdom cannot compute styles; it is
 * covered by the token contrast tests and the Playwright checks on real pages.
 */
export async function axeViolations(container: Element) {
  const result = await axe.run(container, {
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}
