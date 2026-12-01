import type { CompanyRole } from "@tradefast/types";

/**
 * The permission catalog. This file is the source of truth: the database
 * holds the same keys and role templates (migration
 * 20261202010000_permissions.sql), and a test checks that the two match.
 *
 * Kinds, from the master specification's "custom action, record, location
 * and financial permissions":
 * - action: running the company (settings, team, roles, imports).
 * - record: seeing and changing one type of record.
 * - money: seeing costs, margins, pay and company finances.
 * Location is the record scope (all records, or only those a person is
 * assigned to), set per role and per person; see RECORD_SCOPES.
 *
 * Record permissions for records that later phases add (customers in 04,
 * estimates in 05 and so on) are defined now so roles can be set up once.
 * Each phase enforces its own permissions when it adds the records.
 */
export const PERMISSION_KINDS = ["action", "record", "money"] as const;
export type PermissionKind = (typeof PERMISSION_KINDS)[number];

export const PERMISSION_GROUPS = [
  "company",
  "team",
  "customers",
  "sales",
  "work",
  "billing",
  "operations",
  "insight",
  "money",
] as const;
export type PermissionGroup = (typeof PERMISSION_GROUPS)[number];

export const PERMISSION_GROUP_LABELS: Record<PermissionGroup, string> = {
  company: "Company",
  team: "Team",
  customers: "Customers and equipment",
  sales: "Sales",
  work: "Schedule and jobs",
  billing: "Invoices and payments",
  operations: "Time, inventory and purchasing",
  insight: "Reports, marketing and AI",
  money: "Money",
};

interface PermissionDef {
  kind: PermissionKind;
  group: PermissionGroup;
  label: string;
}

const define = <const T extends Record<string, PermissionDef>>(defs: T) => defs;

export const PERMISSION_DEFS = define({
  "company.edit": {
    kind: "action",
    group: "company",
    label: "Change company details and settings",
  },
  "company.plan": { kind: "action", group: "company", label: "See the plan and seats" },
  "audit.view": { kind: "action", group: "company", label: "See the activity log" },
  "data.import": { kind: "action", group: "company", label: "Import data" },
  "data.export": { kind: "action", group: "company", label: "Export data" },

  "team.view": { kind: "action", group: "team", label: "See the team" },
  "team.invite": { kind: "action", group: "team", label: "Invite people" },
  "team.manage": {
    kind: "action",
    group: "team",
    label: "Change roles, suspend and remove people",
  },
  "roles.manage": { kind: "action", group: "team", label: "Make and change custom roles" },

  "customers.view": { kind: "record", group: "customers", label: "See customers" },
  "customers.edit": { kind: "record", group: "customers", label: "Add and change customers" },
  "customers.delete": { kind: "record", group: "customers", label: "Delete customers" },
  "equipment.view": { kind: "record", group: "customers", label: "See equipment" },
  "equipment.edit": { kind: "record", group: "customers", label: "Add and change equipment" },

  "leads.view": { kind: "record", group: "sales", label: "See leads" },
  "leads.edit": { kind: "record", group: "sales", label: "Add and change leads" },
  "estimates.view": { kind: "record", group: "sales", label: "See estimates" },
  "estimates.edit": { kind: "record", group: "sales", label: "Write and change estimates" },
  "estimates.send": { kind: "record", group: "sales", label: "Send estimates to customers" },
  "estimates.approve": {
    kind: "record",
    group: "sales",
    label: "Approve estimates above the discount limit",
  },
  "pricebook.view": { kind: "record", group: "sales", label: "See the pricebook" },
  "pricebook.edit": { kind: "record", group: "sales", label: "Change the pricebook" },
  "memberships.view": { kind: "record", group: "sales", label: "See service agreements" },
  "memberships.edit": {
    kind: "record",
    group: "sales",
    label: "Sell and change service agreements",
  },

  "schedule.view": { kind: "record", group: "work", label: "See the schedule" },
  "schedule.edit": { kind: "record", group: "work", label: "Schedule and dispatch" },
  "jobs.view": { kind: "record", group: "work", label: "See jobs" },
  "jobs.edit": { kind: "record", group: "work", label: "Add and update jobs" },
  "jobs.delete": { kind: "record", group: "work", label: "Delete jobs" },
  "projects.view": { kind: "record", group: "work", label: "See construction projects" },
  "projects.edit": { kind: "record", group: "work", label: "Manage construction projects" },

  "invoices.view": { kind: "record", group: "billing", label: "See invoices" },
  "invoices.edit": { kind: "record", group: "billing", label: "Write and change invoices" },
  "invoices.send": { kind: "record", group: "billing", label: "Send invoices to customers" },
  "invoices.void": { kind: "record", group: "billing", label: "Void invoices" },
  "payments.record": { kind: "record", group: "billing", label: "Take and record payments" },
  "payments.refund": { kind: "record", group: "billing", label: "Refund payments" },

  "time.view_all": { kind: "record", group: "operations", label: "See everyone's time" },
  "time.approve": { kind: "record", group: "operations", label: "Approve time and corrections" },
  "inventory.view": { kind: "record", group: "operations", label: "See inventory" },
  "inventory.edit": { kind: "record", group: "operations", label: "Move and count stock" },
  "purchasing.view": { kind: "record", group: "operations", label: "See purchase orders" },
  "purchasing.edit": { kind: "record", group: "operations", label: "Write purchase orders" },
  "purchasing.approve": {
    kind: "record",
    group: "operations",
    label: "Approve purchases above the spending limit",
  },
  "expenses.view": { kind: "record", group: "operations", label: "See everyone's expenses" },
  "expenses.edit": { kind: "record", group: "operations", label: "Add expenses and receipts" },

  "reports.view": { kind: "record", group: "insight", label: "See reports" },
  "marketing.view": { kind: "record", group: "insight", label: "See marketing" },
  "marketing.edit": { kind: "record", group: "insight", label: "Run marketing" },
  "ai.use": { kind: "action", group: "insight", label: "Use the AI assistant" },
  "ai_manager.manage": {
    kind: "action",
    group: "insight",
    label: "Set what the AI manager may do",
  },

  "money.costs": { kind: "money", group: "money", label: "See costs" },
  "money.margins": { kind: "money", group: "money", label: "See margins and profit" },
  "money.pay_rates": { kind: "money", group: "money", label: "See pay rates" },
  "money.finances": {
    kind: "money",
    group: "money",
    label: "See company finances and bank accounts",
  },
});

export type Permission = keyof typeof PERMISSION_DEFS;
export const PERMISSIONS = Object.keys(PERMISSION_DEFS) as Permission[];

export function isPermission(value: string): value is Permission {
  return Object.hasOwn(PERMISSION_DEFS, value);
}

/** Which records a person sees: all of them, or only those assigned to them. */
export const RECORD_SCOPES = ["all", "assigned"] as const;
export type RecordScope = (typeof RECORD_SCOPES)[number];

export const RECORD_SCOPE_LABELS: Record<RecordScope, string> = {
  all: "All records",
  assigned: "Only records they are assigned to",
};

/**
 * Money limits, in minor units (cents) or basis points. null means no limit;
 * 0 means every such action needs someone with the approve permission.
 */
export interface RoleLimits {
  spendMinor: number | null;
  refundMinor: number | null;
  discountBp: number | null;
}

export interface RoleTemplate {
  permissions: readonly Permission[];
  recordScope: RecordScope;
  limits: RoleLimits;
}

const NO_LIMITS: RoleLimits = { spendMinor: null, refundMinor: null, discountBp: null };
const ZERO_LIMITS: RoleLimits = { spendMinor: 0, refundMinor: 0, discountBp: 0 };

const FIELD_BASE: readonly Permission[] = [
  "customers.view",
  "equipment.view",
  "schedule.view",
  "jobs.view",
  "ai.use",
];

/**
 * Default permissions per role. Owners can't be limited. Defaults (Phase 03
 * plan): money is hidden from field roles and salespeople; accountants see
 * money but can't change the team; subcontractors see only assigned work.
 */
export const ROLE_TEMPLATES: Record<CompanyRole, RoleTemplate> = {
  owner: { permissions: PERMISSIONS, recordScope: "all", limits: NO_LIMITS },
  general_manager: {
    permissions: PERMISSIONS.filter((p) => p !== "roles.manage"),
    recordScope: "all",
    limits: NO_LIMITS,
  },
  office_manager: {
    permissions: [
      "data.import",
      "data.export",
      "team.view",
      "team.invite",
      "customers.view",
      "customers.edit",
      "equipment.view",
      "equipment.edit",
      "leads.view",
      "leads.edit",
      "estimates.view",
      "estimates.edit",
      "estimates.send",
      "pricebook.view",
      "memberships.view",
      "memberships.edit",
      "schedule.view",
      "schedule.edit",
      "jobs.view",
      "jobs.edit",
      "projects.view",
      "invoices.view",
      "invoices.edit",
      "invoices.send",
      "payments.record",
      "time.view_all",
      "inventory.view",
      "purchasing.view",
      "purchasing.edit",
      "expenses.view",
      "expenses.edit",
      "reports.view",
      "marketing.view",
      "ai.use",
      "money.costs",
      "money.margins",
    ],
    recordScope: "all",
    limits: ZERO_LIMITS,
  },
  dispatcher: {
    permissions: [
      "team.view",
      "customers.view",
      "customers.edit",
      "equipment.view",
      "leads.view",
      "estimates.view",
      "memberships.view",
      "schedule.view",
      "schedule.edit",
      "jobs.view",
      "jobs.edit",
      "projects.view",
      "invoices.view",
      "time.view_all",
      "inventory.view",
      "ai.use",
    ],
    recordScope: "all",
    limits: ZERO_LIMITS,
  },
  salesperson: {
    permissions: [
      "customers.view",
      "customers.edit",
      "equipment.view",
      "leads.view",
      "leads.edit",
      "estimates.view",
      "estimates.edit",
      "estimates.send",
      "pricebook.view",
      "memberships.view",
      "memberships.edit",
      "schedule.view",
      "jobs.view",
      "projects.view",
      "marketing.view",
      "ai.use",
    ],
    recordScope: "all",
    limits: ZERO_LIMITS,
  },
  project_manager: {
    permissions: [
      "team.view",
      "customers.view",
      "customers.edit",
      "equipment.view",
      "equipment.edit",
      "leads.view",
      "estimates.view",
      "estimates.edit",
      "estimates.send",
      "pricebook.view",
      "schedule.view",
      "schedule.edit",
      "jobs.view",
      "jobs.edit",
      "projects.view",
      "projects.edit",
      "invoices.view",
      "time.view_all",
      "time.approve",
      "inventory.view",
      "purchasing.view",
      "purchasing.edit",
      "expenses.view",
      "expenses.edit",
      "reports.view",
      "ai.use",
      "money.costs",
      "money.margins",
    ],
    recordScope: "all",
    limits: ZERO_LIMITS,
  },
  technician: {
    permissions: [
      ...FIELD_BASE,
      "equipment.edit",
      "jobs.edit",
      "estimates.view",
      "estimates.edit",
      "estimates.send",
      "pricebook.view",
      "invoices.view",
      "invoices.edit",
      "invoices.send",
      "payments.record",
      "inventory.view",
      "expenses.edit",
    ],
    recordScope: "assigned",
    limits: ZERO_LIMITS,
  },
  installer: {
    permissions: [
      ...FIELD_BASE,
      "equipment.edit",
      "jobs.edit",
      "projects.view",
      "pricebook.view",
      "inventory.view",
      "expenses.edit",
    ],
    recordScope: "assigned",
    limits: ZERO_LIMITS,
  },
  apprentice: {
    permissions: [...FIELD_BASE, "projects.view"],
    recordScope: "assigned",
    limits: ZERO_LIMITS,
  },
  accountant: {
    permissions: [
      "company.plan",
      "audit.view",
      "data.export",
      "team.view",
      "customers.view",
      "estimates.view",
      "memberships.view",
      "jobs.view",
      "projects.view",
      "invoices.view",
      "invoices.edit",
      "invoices.send",
      "invoices.void",
      "payments.record",
      "payments.refund",
      "time.view_all",
      "time.approve",
      "inventory.view",
      "purchasing.view",
      "purchasing.approve",
      "expenses.view",
      "expenses.edit",
      "reports.view",
      "ai.use",
      "money.costs",
      "money.margins",
      "money.pay_rates",
      "money.finances",
    ],
    recordScope: "all",
    limits: { spendMinor: 0, refundMinor: null, discountBp: 0 },
  },
  subcontractor: {
    permissions: [
      "customers.view",
      "equipment.view",
      "schedule.view",
      "jobs.view",
      "jobs.edit",
      "projects.view",
    ],
    recordScope: "assigned",
    limits: ZERO_LIMITS,
  },
};
