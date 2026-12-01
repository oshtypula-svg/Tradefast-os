import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { COMPANY_ROLES } from "@tradefast/types";
import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  PERMISSION_DEFS,
  PERMISSION_GROUP_LABELS,
  ROLE_TEMPLATES,
  can,
  exceedsLimit,
  grantableRoles,
  isPermission,
  resolvePermissions,
  type Permission,
} from "./index";

const migrationsDir = join(import.meta.dirname, "../../../supabase/migrations");
const sql = readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join(migrationsDir, f), "utf8"))
  .join("\n");

function insertedRows(table: string): string[][] {
  const match = new RegExp(
    `insert into public\\.${table} \\([^)]*\\) values\\n([\\s\\S]*?);\\n`,
  ).exec(sql);
  if (!match?.[1]) throw new Error(`no seed for ${table}`);
  return [...match[1].matchAll(/\(([^)]*)\)/g)].map((m) =>
    (m[1] as string).split(",").map((v) => v.trim().replace(/^'|'$/g, "")),
  );
}

describe("the database matches the catalog", () => {
  it("permissions", () => {
    expect(insertedRows("permissions")).toEqual(
      PERMISSIONS.map((p, i) => [
        p,
        PERMISSION_DEFS[p].kind,
        PERMISSION_DEFS[p].group,
        String(i + 1),
      ]),
    );
  });

  it("role templates", () => {
    const n = (v: number | null) => (v === null ? "null" : String(v));
    expect(insertedRows("role_templates")).toEqual(
      COMPANY_ROLES.map((r) => {
        const t = ROLE_TEMPLATES[r];
        return [
          r,
          t.recordScope,
          n(t.limits.spendMinor),
          n(t.limits.refundMinor),
          n(t.limits.discountBp),
        ];
      }),
    );
  });

  it("role template permissions", () => {
    const expected = COMPANY_ROLES.filter((r) => r !== "owner").flatMap((r) =>
      ROLE_TEMPLATES[r].permissions.map((p) => [r, p]),
    );
    expect(insertedRows("role_template_permissions")).toEqual(expected);
  });
});

describe("catalog", () => {
  it("keys are well formed and grouped", () => {
    for (const p of PERMISSIONS) {
      expect(p).toMatch(/^[a-z_]+\.[a-z_]+$/);
      expect(PERMISSION_GROUP_LABELS[PERMISSION_DEFS[p].group]).toBeTruthy();
    }
  });

  it("templates use only known permissions, once each", () => {
    for (const r of COMPANY_ROLES) {
      const list = ROLE_TEMPLATES[r].permissions;
      expect(list.every(isPermission)).toBe(true);
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it("follows the plan's defaults", () => {
    const has = (r: keyof typeof ROLE_TEMPLATES, p: Permission) =>
      ROLE_TEMPLATES[r].permissions.includes(p);
    for (const r of [
      "technician",
      "installer",
      "apprentice",
      "subcontractor",
      "salesperson",
    ] as const) {
      expect(has(r, "money.costs") || has(r, "money.margins")).toBe(false);
    }
    expect(has("accountant", "money.finances")).toBe(true);
    expect(has("accountant", "team.manage") || has("accountant", "team.invite")).toBe(false);
    expect(has("general_manager", "roles.manage")).toBe(false);
    expect(COMPANY_ROLES.filter((r) => has(r, "team.invite"))).toEqual([
      "owner",
      "general_manager",
      "office_manager",
    ]);
    expect(has("subcontractor", "team.view")).toBe(false);
    expect(ROLE_TEMPLATES.subcontractor.recordScope).toBe("assigned");
  });
});

describe("resolvePermissions", () => {
  it("owners have everything, after two-step sign-in", () => {
    expect(resolvePermissions({ role: "owner", aal: "aal2" }).permissions).toEqual(PERMISSIONS);
    const aal1 = resolvePermissions({ role: "owner", aal: "aal1" });
    expect(aal1.permissions).toEqual([]);
    expect(aal1.twoStepSatisfied).toBe(false);
  });

  it("owners can't be limited", () => {
    const r = resolvePermissions({
      role: "owner",
      aal: "aal2",
      overrides: [{ permission: "team.view", effect: "deny" }],
      recordScope: "assigned",
    });
    expect(can(r, "team.view")).toBe(true);
    expect(r.recordScope).toBe("all");
  });

  it("a deny wins over the role and a grant", () => {
    const r = resolvePermissions({
      role: "general_manager",
      overrides: [
        { permission: "company.edit", effect: "deny" },
        { permission: "company.edit", effect: "grant" },
        { permission: "roles.manage", effect: "grant" },
      ],
    });
    expect(can(r, "company.edit")).toBe(false);
    expect(can(r, "roles.manage")).toBe(true);
  });

  it("a custom role replaces the template", () => {
    const r = resolvePermissions({
      role: "technician",
      customRole: {
        id: "x",
        name: "Ride-along tech",
        basedOn: "technician",
        permissions: ["jobs.view"],
        recordScope: "assigned",
        limits: { spendMinor: 0, refundMinor: 0, discountBp: 0 },
      },
    });
    expect(r.permissions).toEqual(["jobs.view"]);
    expect(r.customRoleName).toBe("Ride-along tech");
  });

  it("can() is false without permissions", () => {
    expect(can(null, "jobs.view")).toBe(false);
  });

  it("limits", () => {
    expect(exceedsLimit(null, 1_000_000)).toBe(false);
    expect(exceedsLimit(0, 1)).toBe(true);
    expect(exceedsLimit(5000, 5000)).toBe(false);
  });
});

describe("grantableRoles", () => {
  it("owners give any role; office managers only roles within their own permissions", () => {
    expect(grantableRoles(resolvePermissions({ role: "owner", aal: "aal2" }))).toContain("owner");
    const om = grantableRoles(resolvePermissions({ role: "office_manager" }));
    expect(om).toContain("technician");
    expect(om).toContain("subcontractor");
    expect(om).not.toContain("general_manager");
    expect(om).not.toContain("accountant");
    expect(om).not.toContain("owner");
    expect(grantableRoles(resolvePermissions({ role: "general_manager" }))).not.toContain("owner");
    expect(grantableRoles(null)).toEqual([]);
  });
});
