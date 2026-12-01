/**
 * Roles, permissions and entitlement checks shared by client and server.
 *
 * The database decides (private.can in supabase/migrations); this package
 * mirrors the same rules so apps can hide what a person can't do and the API
 * can refuse early. Hiding is never the only check.
 */
import { COMPANY_ROLES, MFA_REQUIRED_ROLES, type CompanyRole } from "@tradefast/types";
import {
  PERMISSIONS,
  ROLE_TEMPLATES,
  type Permission,
  type RecordScope,
  type RoleLimits,
} from "./catalog";

export * from "./catalog";
export * from "./workspaces";

export const PERMISSIONS_PACKAGE = "@tradefast/permissions" as const;

export const OVERRIDE_EFFECTS = ["grant", "deny"] as const;
export type OverrideEffect = (typeof OVERRIDE_EFFECTS)[number];

export interface PermissionOverride {
  permission: Permission;
  effect: OverrideEffect;
}

/**
 * A company's own role, made from one of the built-in roles. People given it
 * keep that built-in role too (the database checks they match).
 */
export interface CustomRoleDefinition {
  id: string;
  name: string;
  basedOn: Exclude<CompanyRole, "owner">;
  permissions: readonly Permission[];
  recordScope: RecordScope;
  limits: RoleLimits;
}

/** A custom role as the role list shows it, with how many people have it. */
export interface CustomRoleSummary extends CustomRoleDefinition {
  memberCount: number;
}

/**
 * Custom roles a person may give others: those whose permissions they all
 * have (owners: all). The database applies the same rule.
 */
export function grantableCustomRoles<T extends CustomRoleDefinition>(
  effective: EffectivePermissions | null | undefined,
  roles: readonly T[],
): T[] {
  if (!effective) return [];
  if (effective.role === "owner" && effective.twoStepSatisfied) return [...roles];
  const mine = new Set(effective.permissions);
  return roles.filter((r) => r.permissions.every((p) => mine.has(p)));
}

/** What one person may do in one company, as the API returns it. */
export interface EffectivePermissions {
  role: CompanyRole;
  customRoleId: string | null;
  customRoleName: string | null;
  permissions: Permission[];
  recordScope: RecordScope;
  limits: RoleLimits;
  /** False until two-step sign-in passes, for roles that need it. */
  twoStepSatisfied: boolean;
}

export interface ResolveInput {
  role: CompanyRole;
  customRole?: CustomRoleDefinition | null;
  overrides?: readonly PermissionOverride[];
  recordScope?: RecordScope | null;
  aal?: "aal1" | "aal2";
}

/**
 * The same rules as private.effective_permissions in the database:
 * 1. Owners have every permission; nothing can take one away.
 * 2. Otherwise start from the custom role if the person has one, else the
 *    built-in role's template.
 * 3. A person's own deny overrides win over grants.
 * 4. Roles that need two-step sign-in get nothing until it passes.
 */
export function resolvePermissions(input: ResolveInput): EffectivePermissions {
  const { role, customRole = null, overrides = [] } = input;
  const twoStepSatisfied = !roleNeedsTwoStep(role) || input.aal === "aal2";
  const base = customRole ?? ROLE_TEMPLATES[role];
  let granted: Set<Permission>;
  if (role === "owner") {
    granted = new Set(PERMISSIONS);
  } else {
    granted = new Set(base.permissions);
    for (const o of overrides) if (o.effect === "grant") granted.add(o.permission);
    for (const o of overrides) if (o.effect === "deny") granted.delete(o.permission);
  }
  return {
    role,
    customRoleId: role === "owner" ? null : (customRole?.id ?? null),
    customRoleName: role === "owner" ? null : (customRole?.name ?? null),
    permissions: twoStepSatisfied ? PERMISSIONS.filter((p) => granted.has(p)) : [],
    recordScope: role === "owner" ? "all" : (input.recordScope ?? base.recordScope),
    limits: role === "owner" ? ROLE_TEMPLATES.owner.limits : base.limits,
    twoStepSatisfied,
  };
}

/**
 * Owners and accountants need two-step sign-in. A person with a custom role
 * keeps the built-in role it was made from, so the rule follows them.
 */
export function roleNeedsTwoStep(role: CompanyRole): boolean {
  return MFA_REQUIRED_ROLES.includes(role);
}

export function can(
  effective: Pick<EffectivePermissions, "permissions"> | null | undefined,
  permission: Permission,
): boolean {
  return effective?.permissions.includes(permission) ?? false;
}

export function canAny(
  effective: Pick<EffectivePermissions, "permissions"> | null | undefined,
  permissions: readonly Permission[],
): boolean {
  return permissions.some((p) => can(effective, p));
}

/** True when an amount needs approval under a limit (null = no limit). */
export function exceedsLimit(limit: number | null, amount: number): boolean {
  return limit !== null && amount > limit;
}

/**
 * Roles a person may give others (invite or change to): owners may give any
 * role; others only roles whose permissions they all have, never owner. The
 * database applies the same rule (private.can_grant_role).
 */
export function grantableRoles(effective: EffectivePermissions | null | undefined): CompanyRole[] {
  if (!effective) return [];
  if (effective.role === "owner" && effective.twoStepSatisfied) return [...COMPANY_ROLES];
  const mine = new Set(effective.permissions);
  return COMPANY_ROLES.filter(
    (r) => r !== "owner" && ROLE_TEMPLATES[r].permissions.every((p) => mine.has(p)),
  );
}
