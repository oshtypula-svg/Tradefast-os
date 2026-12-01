import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  COMPANY_ROLES,
  nextOnboardingStep,
  parseSignInMethods,
  COMPANY_ROLE_LABELS,
  HVAC_CATEGORIES,
  HVAC_CATEGORY_LABELS,
  MEMBERSHIP_STATUSES,
} from "./index";

const migrationsDir = join(import.meta.dirname, "../../../supabase/migrations");
const sql = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join(migrationsDir, f), "utf8"))
  .join("\n");

function enumValues(name: string): string[] {
  const match = new RegExp(`create type public\\.${name} as enum \\(([^)]*)\\)`, "i").exec(sql);
  if (!match?.[1]) throw new Error(`enum ${name} not found in migrations`);
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1] as string);
}

describe("shared types match the database", () => {
  it("HVAC categories", () => expect([...HVAC_CATEGORIES]).toEqual(enumValues("hvac_category")));
  it("company roles", () => expect([...COMPANY_ROLES]).toEqual(enumValues("company_role")));
  it("membership statuses", () =>
    expect([...MEMBERSHIP_STATUSES]).toEqual(enumValues("membership_status")));
});

describe("labels", () => {
  it("every category and role has a label", () => {
    expect(Object.keys(HVAC_CATEGORY_LABELS)).toEqual([...HVAC_CATEGORIES]);
    expect(Object.keys(COMPANY_ROLE_LABELS)).toEqual([...COMPANY_ROLES]);
  });

  it("all four HVAC categories are present", () => expect(HVAC_CATEGORIES).toHaveLength(4));
});

describe("extra sign-in methods", () => {
  it("reads a comma-separated list and ignores unknown names", () => {
    expect(parseSignInMethods(undefined)).toEqual([]);
    expect(parseSignInMethods("")).toEqual([]);
    expect(parseSignInMethods(" Passkey, google ,facebook")).toEqual(["google", "passkey"]);
  });
});

describe("onboarding order", () => {
  it("finds the next step still to do, wrapping round", () => {
    expect(nextOnboardingStep({ company: "done" })).toBe("services");
    expect(nextOnboardingStep({ company: "done", services: "skipped" }, "team")).toBe("import");
    expect(
      nextOnboardingStep({ company: "done", team: "done", settings: "done" }, "settings"),
    ).toBe("services");
    expect(
      nextOnboardingStep({ company: "done", services: "done", team: "skipped", settings: "done" }),
    ).toBe("workspace");
    expect(
      nextOnboardingStep({
        company: "done",
        services: "done",
        workspace: "done",
        team: "skipped",
        settings: "done",
      }),
    ).toBe("import");
    expect(
      nextOnboardingStep({
        company: "done",
        services: "done",
        workspace: "done",
        team: "skipped",
        import: "skipped",
        settings: "done",
      }),
    ).toBeNull();
  });
});
