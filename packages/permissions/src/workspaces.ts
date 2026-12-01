import type { CompanyRole, InterfaceMode, WorkspaceKind } from "@tradefast/types";
import type { Permission } from "./catalog";

/**
 * Workspaces and interface modes (decision 0018).
 *
 * A person's workspace (owner, office or field) follows their role; a custom
 * role keeps the built-in role it was made from. Their interface mode is
 * their own choice, defaulting by role: Simple for field roles, Professional
 * for everyone else. Neither one grants anything: what a person can open is
 * always decided by their permissions, and the server checks every request.
 */
export const ROLE_WORKSPACE: Record<CompanyRole, WorkspaceKind> = {
  owner: "owner",
  general_manager: "owner",
  office_manager: "office",
  dispatcher: "office",
  salesperson: "office",
  project_manager: "office",
  accountant: "office",
  technician: "field",
  installer: "field",
  apprentice: "field",
  subcontractor: "field",
};

export function workspaceForRole(role: CompanyRole): WorkspaceKind {
  return ROLE_WORKSPACE[role];
}

export function defaultInterfaceMode(role: CompanyRole): InterfaceMode {
  return ROLE_WORKSPACE[role] === "field" ? "simple" : "professional";
}

/** Every area of the product, in navigation order. */
export const SECTION_KEYS = [
  "dashboard",
  "ai_manager",
  "schedule",
  "dispatch",
  "jobs",
  "projects",
  "customers",
  "estimates",
  "invoices",
  "memberships",
  "inventory",
  "purchasing",
  "team",
  "financials",
  "job_costing",
  "marketing",
  "engineering",
  "assistant",
  "settings",
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export interface SectionRule {
  /** Any one of these opens the area; none listed means everyone. */
  anyOf: readonly Permission[];
  /** Workspaces where the area is an essential, shown in Simple mode. */
  essentialFor: readonly WorkspaceKind[];
}

const ALL: readonly WorkspaceKind[] = ["owner", "office", "field"];

export const SECTION_RULES: Record<SectionKey, SectionRule> = {
  dashboard: { anyOf: [], essentialFor: ALL },
  ai_manager: { anyOf: ["ai_manager.manage"], essentialFor: ["owner"] },
  schedule: { anyOf: ["schedule.view"], essentialFor: ALL },
  dispatch: { anyOf: ["schedule.edit"], essentialFor: ["office"] },
  jobs: { anyOf: ["jobs.view"], essentialFor: ALL },
  projects: { anyOf: ["projects.view"], essentialFor: [] },
  customers: { anyOf: ["customers.view", "leads.view"], essentialFor: ALL },
  estimates: { anyOf: ["estimates.view"], essentialFor: ["owner", "office"] },
  invoices: { anyOf: ["invoices.view"], essentialFor: ["owner", "office"] },
  memberships: { anyOf: ["memberships.view"], essentialFor: [] },
  inventory: { anyOf: ["inventory.view"], essentialFor: [] },
  purchasing: { anyOf: ["purchasing.view"], essentialFor: [] },
  team: { anyOf: ["team.view"], essentialFor: ["owner", "office"] },
  financials: { anyOf: ["money.finances"], essentialFor: ["owner"] },
  job_costing: { anyOf: ["money.costs"], essentialFor: [] },
  marketing: { anyOf: ["marketing.view"], essentialFor: [] },
  engineering: { anyOf: [], essentialFor: [] },
  assistant: { anyOf: ["ai.use"], essentialFor: ["field"] },
  settings: { anyOf: [], essentialFor: ALL },
};

/** True when the person's permissions open the area at all. */
export function canOpenSection(
  permissions: readonly Permission[] | null | undefined,
  key: SectionKey,
): boolean {
  const { anyOf } = SECTION_RULES[key];
  if (anyOf.length === 0) return true;
  return anyOf.some((p) => permissions?.includes(p) ?? false);
}

/**
 * The areas in a person's navigation: Simple shows only their workspace's
 * essentials; Professional and Advanced show everything they may open.
 */
export function visibleSections(
  permissions: readonly Permission[] | null | undefined,
  workspace: WorkspaceKind,
  mode: InterfaceMode,
): SectionKey[] {
  return SECTION_KEYS.filter(
    (key) =>
      canOpenSection(permissions, key) &&
      (mode !== "simple" || SECTION_RULES[key].essentialFor.includes(workspace)),
  );
}

/** Things a person can start from anywhere ("New" menu and command palette). */
export const QUICK_CREATE_KEYS = ["job", "estimate", "customer", "invoice", "invite"] as const;
export type QuickCreateKey = (typeof QUICK_CREATE_KEYS)[number];

export const QUICK_CREATE_RULES: Record<
  QuickCreateKey,
  { permission: Permission; section: SectionKey; label: string }
> = {
  job: { permission: "jobs.edit", section: "jobs", label: "New job" },
  estimate: { permission: "estimates.edit", section: "estimates", label: "New estimate" },
  customer: { permission: "customers.edit", section: "customers", label: "New customer" },
  invoice: { permission: "invoices.edit", section: "invoices", label: "New invoice" },
  invite: { permission: "team.invite", section: "team", label: "Invite someone" },
};

/** Quick-create items the person may use and whose area is in their navigation. */
export function quickCreateItems(
  permissions: readonly Permission[] | null | undefined,
  workspace: WorkspaceKind,
  mode: InterfaceMode,
): QuickCreateKey[] {
  const sections = new Set(visibleSections(permissions, workspace, mode));
  return QUICK_CREATE_KEYS.filter(
    (key) =>
      (permissions?.includes(QUICK_CREATE_RULES[key].permission) ?? false) &&
      sections.has(QUICK_CREATE_RULES[key].section),
  );
}
