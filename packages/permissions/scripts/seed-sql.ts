// Prints the SQL that seeds the permission catalog and role templates, for
// pasting into a migration when the catalog changes. A test checks that the
// migrations and src/catalog.ts agree.
import { PERMISSIONS, PERMISSION_DEFS, ROLE_TEMPLATES } from "../src/catalog.ts";

const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const n = (v: number | null) => (v === null ? "null" : String(v));

const lines: string[] = [];
lines.push("insert into public.permissions (key, kind, group_key, sort_order) values");
lines.push(
  PERMISSIONS.map(
    (p, i) =>
      `  (${q(p)}, ${q(PERMISSION_DEFS[p].kind)}, ${q(PERMISSION_DEFS[p].group)}, ${i + 1})`,
  ).join(",\n") + ";",
);
lines.push("");
lines.push(
  "insert into public.role_templates (role, record_scope, spend_limit_minor, refund_limit_minor, discount_limit_bp) values",
);
lines.push(
  Object.entries(ROLE_TEMPLATES)
    .map(
      ([role, t]) =>
        `  (${q(role)}, ${q(t.recordScope)}, ${n(t.limits.spendMinor)}, ${n(t.limits.refundMinor)}, ${n(t.limits.discountBp)})`,
    )
    .join(",\n") + ";",
);
lines.push("");
lines.push("insert into public.role_template_permissions (role, permission) values");
const rows: string[] = [];
for (const [role, t] of Object.entries(ROLE_TEMPLATES)) {
  if (role === "owner") continue; // owners always have everything
  for (const p of t.permissions) rows.push(`  (${q(role)}, ${q(p)})`);
}
lines.push(rows.join(",\n") + ";");
console.log(lines.join("\n"));
