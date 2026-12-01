import { COMPANY_ROLES } from "@tradefast/types";
import { describe, expect, it } from "vitest";
import {
  QUICK_CREATE_KEYS,
  QUICK_CREATE_RULES,
  ROLE_TEMPLATES,
  SECTION_KEYS,
  SECTION_RULES,
  canOpenSection,
  defaultInterfaceMode,
  isPermission,
  quickCreateItems,
  resolvePermissions,
  visibleSections,
  workspaceForRole,
} from "./index";

const perms = (role: (typeof COMPANY_ROLES)[number]) =>
  resolvePermissions({ role, aal: "aal2" }).permissions;

describe("workspaces", () => {
  it("gives every role a workspace and a default mode", () => {
    for (const role of COMPANY_ROLES) {
      expect(["owner", "office", "field"]).toContain(workspaceForRole(role));
    }
    expect(workspaceForRole("owner")).toBe("owner");
    expect(workspaceForRole("general_manager")).toBe("owner");
    expect(workspaceForRole("dispatcher")).toBe("office");
    expect(workspaceForRole("accountant")).toBe("office");
    expect(workspaceForRole("technician")).toBe("field");
    expect(workspaceForRole("subcontractor")).toBe("field");
    // Plan decision 2: Simple for field roles, Professional for everyone else.
    expect(defaultInterfaceMode("technician")).toBe("simple");
    expect(defaultInterfaceMode("installer")).toBe("simple");
    expect(defaultInterfaceMode("apprentice")).toBe("simple");
    expect(defaultInterfaceMode("subcontractor")).toBe("simple");
    expect(defaultInterfaceMode("owner")).toBe("professional");
    expect(defaultInterfaceMode("office_manager")).toBe("professional");
  });

  it("only names permissions from the catalog", () => {
    for (const key of SECTION_KEYS) {
      for (const p of SECTION_RULES[key].anyOf) expect(isPermission(p)).toBe(true);
    }
    for (const key of QUICK_CREATE_KEYS) {
      expect(isPermission(QUICK_CREATE_RULES[key].permission)).toBe(true);
    }
  });

  it("never shows an area the person's permissions don't open", () => {
    for (const role of COMPANY_ROLES) {
      const p = perms(role);
      for (const mode of ["simple", "professional", "advanced"] as const) {
        for (const key of visibleSections(p, workspaceForRole(role), mode)) {
          expect(canOpenSection(p, key)).toBe(true);
        }
      }
    }
    // Nothing granted: only the areas everyone has.
    expect(visibleSections([], "office", "professional")).toEqual([
      "dashboard",
      "engineering",
      "settings",
    ]);
  });

  it("keeps Simple to the workspace's essentials", () => {
    const tech = perms("technician");
    const simple = visibleSections(tech, "field", "simple");
    expect(simple).toContain("jobs");
    expect(simple).toContain("schedule");
    expect(simple).not.toContain("inventory");
    const pro = visibleSections(tech, "field", "professional");
    expect(pro.length).toBeGreaterThan(simple.length);
    for (const key of simple) expect(pro).toContain(key);
    // Advanced never hides more than Professional.
    expect(visibleSections(tech, "field", "advanced")).toEqual(pro);
  });

  it("hides money areas from roles without money permissions", () => {
    expect(ROLE_TEMPLATES.technician.permissions).not.toContain("money.finances");
    expect(visibleSections(perms("technician"), "field", "advanced")).not.toContain("financials");
    expect(visibleSections(perms("owner"), "owner", "simple")).toContain("financials");
  });

  it("offers quick create only for what the person may make", () => {
    expect(quickCreateItems(perms("owner"), "owner", "professional")).toEqual([
      ...QUICK_CREATE_KEYS,
    ]);
    const tech = quickCreateItems(perms("technician"), "field", "professional");
    expect(tech).not.toContain("invite");
    expect(quickCreateItems(perms("apprentice"), "field", "professional")).not.toContain(
      "estimate",
    );
    expect(quickCreateItems([], "office", "advanced")).toEqual([]);
  });
});
