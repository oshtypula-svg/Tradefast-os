/**
 * Shared domain types used by every app and service. The lists here must
 * match the database enums in supabase/migrations (a test checks this).
 */

/** The four HVAC business categories. All four are first-class. */
export const HVAC_CATEGORIES = [
  "residential_service",
  "installation",
  "new_construction_remodel",
  "commercial",
] as const;
export type HvacCategory = (typeof HVAC_CATEGORIES)[number];

export const HVAC_CATEGORY_LABELS: Record<HvacCategory, string> = {
  residential_service: "Residential service",
  installation: "Installation and replacement",
  new_construction_remodel: "New construction and remodel",
  commercial: "Commercial",
};

/** Roles a person can hold in a company. Permissions per role: Phase 03. */
export const COMPANY_ROLES = [
  "owner",
  "general_manager",
  "office_manager",
  "dispatcher",
  "salesperson",
  "project_manager",
  "technician",
  "installer",
  "apprentice",
  "accountant",
  "subcontractor",
] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];

export const COMPANY_ROLE_LABELS: Record<CompanyRole, string> = {
  owner: "Owner",
  general_manager: "General manager",
  office_manager: "Office manager",
  dispatcher: "Dispatcher",
  salesperson: "Salesperson",
  project_manager: "Project manager",
  technician: "Technician",
  installer: "Installer",
  apprentice: "Apprentice",
  accountant: "Accountant",
  subcontractor: "Subcontractor",
};

/** Roles that must use MFA (owner decision 2026-12-01, Phase 02 plan). */
export const MFA_REQUIRED_ROLES: readonly CompanyRole[] = ["owner", "accountant"];

export const MEMBERSHIP_STATUSES = ["active", "suspended", "removed"] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

/** Error codes the API returns. Clients branch on these, never on messages. */
export const API_ERROR_CODES = [
  "not_found",
  "method_not_allowed",
  "unauthenticated",
  "invalid_token",
  "token_expired",
  "session_revoked",
  "mfa_required",
  "company_required",
  "invalid_company_id",
  "not_a_member",
  "not_allowed",
  "invalid_input",
  "idempotency_key_required",
  "rate_limited",
  "seat_limit_reached",
  "already_on_team",
  "already_invited",
  "invite_not_found",
  "invite_closed",
  "invite_wrong_account",
  "member_not_found",
  "role_not_found",
  "role_name_taken",
  "import_not_found",
  "upstream_unavailable",
  "internal_error",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface Membership {
  companyId: string;
  companyName: string;
  role: CompanyRole;
}

/** Response of GET /v1/me. */
export interface Me {
  user: { id: string; email: string | null; aal: "aal1" | "aal2" };
  memberships: Membership[];
}

/** A company's profile, as the API returns it. */
export interface CompanyProfile {
  id: string;
  name: string;
  legalName: string | null;
  timeZone: string;
  categories: HvacCategory[];
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  countryCode: string;
}

/** The area a company works in. */
export interface CompanyServices {
  categories: HvacCategory[];
  /** Miles from the company address; null when not set. */
  serviceRadiusMiles: number | null;
  /** ZIP or postal codes served, upper case. */
  servicePostalCodes: string[];
}

export const MEASUREMENT_UNITS = ["imperial", "metric"] as const;
export type MeasurementUnits = (typeof MEASUREMENT_UNITS)[number];

/** How customers reach the company and how it measures. */
export interface CompanySettings {
  phone: string | null;
  contactEmail: string | null;
  website: string | null;
  units: MeasurementUnits;
}

/**
 * Onboarding after the company is made. Every step after "company" can be
 * skipped and finished later from the checklist.
 */
export const ONBOARDING_STEPS = [
  "company",
  "services",
  "workspace",
  "team",
  "import",
  "settings",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
export type OnboardingStatus = "done" | "skipped";

export const ONBOARDING_STEP_LABELS: Record<OnboardingStep, string> = {
  company: "Company",
  services: "Services and service area",
  workspace: "Your workspace",
  team: "Invite your team",
  import: "Bring in your data",
  settings: "Contact details and units",
};

/**
 * Steps with a screen. Every step has one since Phase 03 step 8; the list
 * stays so a future step can be added before its screen.
 */
export const ONBOARDING_READY: readonly OnboardingStep[] = ONBOARDING_STEPS;

export function visibleOnboardingSteps(): OnboardingStep[] {
  return ONBOARDING_STEPS.filter((s) => ONBOARDING_READY.includes(s));
}

/**
 * The next step still to do after `after` (wrapping round), or from the
 * start; null when every step is done or skipped.
 */
export function nextOnboardingStep(
  done: Partial<Record<OnboardingStep, OnboardingStatus>>,
  after?: OnboardingStep,
): OnboardingStep | null {
  const steps = visibleOnboardingSteps();
  const start = after ? steps.indexOf(after) + 1 : 0;
  const ordered = [...steps.slice(start), ...steps.slice(0, start)];
  return ordered.find((s) => !done[s]) ?? null;
}

/**
 * How much of the interface a person sees, chosen per person and never tied
 * to the plan: Simple shows only the essentials for their work, Professional
 * everything they may use, Advanced adds denser layouts and power tools.
 */
export const INTERFACE_MODES = ["simple", "professional", "advanced"] as const;
export type InterfaceMode = (typeof INTERFACE_MODES)[number];

export const INTERFACE_MODE_LABELS: Record<InterfaceMode, string> = {
  simple: "Simple",
  professional: "Professional",
  advanced: "Advanced",
};

/** The home screen and navigation a role gets (customer arrives in Phase 12). */
export const WORKSPACE_KINDS = ["owner", "office", "field"] as const;
export type WorkspaceKind = (typeof WORKSPACE_KINDS)[number];

/** Response of GET and PUT /v1/workspace. */
export interface WorkspacePreferences {
  workspace: WorkspaceKind;
  /** The mode in use: the person's choice, or their role's default. */
  mode: InterfaceMode;
  /** The role's default, used when the person hasn't chosen. */
  defaultMode: InterfaceMode;
  /** True when the person picked the mode themselves. */
  chosen: boolean;
}

/** Response of GET /v1/onboarding. */
export interface Onboarding {
  /** Steps done or skipped; a missing step is still to do. */
  steps: Partial<Record<OnboardingStep, OnboardingStatus>>;
  services: CompanyServices;
  settings: CompanySettings;
}

/** Response of GET and PATCH /v1/company and POST /v1/companies. */
export interface CurrentCompany {
  company: CompanyProfile;
  role: CompanyRole;
}

/** Body of a 422 invalid_input error: one message per field. */
export interface InvalidInputError {
  error: "invalid_input";
  requestId: string;
  fields: Record<string, string>;
}

/** A device signed in to the person's account (GET /v1/sessions). */
export interface SessionInfo {
  id: string;
  createdAt: string;
  lastActiveAt: string;
  userAgent: string | null;
  ip: string | null;
  aal: "aal1" | "aal2";
  current: boolean;
}

/** Response of GET /v1/recovery-codes. */
export interface RecoveryCodesStatus {
  /** Unused recovery codes left. */
  left: number;
}

/** Response of POST /v1/recovery-codes: shown once, never stored in plain text. */
export interface NewRecoveryCodes {
  codes: string[];
}

/** True when this role must pass two-step sign-in to work in the company. */
export function requiresMfa(role: CompanyRole): boolean {
  return MFA_REQUIRED_ROLES.includes(role);
}

/**
 * Sign-in methods beyond email that are built but off until their accounts
 * exist (Apple Developer, Google Cloud) or the owner turns them on. Apps read
 * a comma-separated list, such as "apple,google,passkey", from their config.
 */
export const EXTRA_SIGN_IN_METHODS = ["apple", "google", "passkey"] as const;
export type ExtraSignInMethod = (typeof EXTRA_SIGN_IN_METHODS)[number];

/** Reads the turned-on methods from a config value. Unknown names are ignored. */
export function parseSignInMethods(value: string | null | undefined): ExtraSignInMethod[] {
  const wanted = new Set(
    (value ?? "")
      .split(",")
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean),
  );
  return EXTRA_SIGN_IN_METHODS.filter((m) => wanted.has(m));
}

/** A person on a company's team, as GET /v1/team returns it. */
export interface TeamMember {
  membershipId: string;
  userId: string;
  displayName: string;
  email: string;
  role: CompanyRole;
  customRoleId: string | null;
  customRoleName: string | null;
  status: MembershipStatus;
  joinedAt: string;
}

/**
 * One person's access, for the member screen (GET /v1/team/members/:id).
 * Permission keys are strings here; @tradefast/permissions has the catalog.
 */
export interface MemberAccess {
  membershipId: string;
  role: CompanyRole;
  customRoleId: string | null;
  customRoleName: string | null;
  status: MembershipStatus;
  /** Set for this person only; null uses the role's scope. */
  recordScope: "all" | "assigned" | null;
  roleRecordScope: "all" | "assigned";
  overrides: { permission: string; effect: "grant" | "deny" }[];
  /** What they end up with (before two-step sign-in, for roles that need it). */
  permissions: string[];
}

export const INVITE_STATUSES = ["pending", "accepted", "cancelled"] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

export interface TeamInvite {
  id: string;
  email: string;
  role: CompanyRole;
  customRoleId: string | null;
  status: InviteStatus;
  expiresAt: string;
  sentCount: number;
  lastSentAt: string;
  createdAt: string;
}

/** Seats on the company's plan. Subcontractors don't use one. */
export interface CompanySeats {
  plan: string;
  limit: number;
  used: number;
  trialEndsAt: string | null;
}

export interface TeamOverview {
  members: TeamMember[];
  /** Open invites; empty for people who can't invite or manage the team. */
  invites: TeamInvite[];
  seats: CompanySeats;
}

/** Response of creating or resending an invite. The link holds the secret token. */
export interface SentInvite {
  id: string;
  email: string;
  link: string;
  /** False when no email service is set up; share the link another way. */
  emailSent: boolean;
}

export interface InvitePreview {
  companyName: string;
  role: CompanyRole;
  customRoleName: string | null;
  email: string;
  invitedBy: string | null;
  state: "open" | "accepted" | "cancelled" | "expired";
  expiresAt: string;
}

/**
 * What a CSV import can bring in. Team invites come first (Phase 03);
 * customers and equipment join in Phase 04 and the pricebook in Phase 05,
 * on the same framework.
 */
export const IMPORT_KINDS = ["team_invites"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

export const IMPORT_KIND_LABELS: Record<ImportKind, string> = {
  team_invites: "Team invites",
};

/** One row that wasn't imported. `line` is the line in the file (the header is line 1). */
export interface ImportRowError {
  line: number;
  message: string;
}

/** An import run, as GET /v1/imports and POST /v1/imports return it. */
export interface ImportRun {
  id: string;
  kind: ImportKind;
  fileName: string;
  /** "running" only while the run is in progress or if it stopped part way. */
  status: "running" | "completed";
  totalRows: number;
  importedRows: number;
  failedRows: number;
  createdAt: string;
  createdByName: string | null;
  /** Present on a single run (GET /v1/imports/:id and POST); left out of lists. */
  errors?: ImportRowError[];
}

/** Currencies a company can work in; more join with payments (Phase 08). */
export const CURRENCIES = ["USD", "CAD", "MXN", "EUR", "GBP", "AUD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const DATE_FORMATS = ["mdy", "dmy", "ymd"] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

/** One day's opening hours, "HH:MM" in the company's time zone. */
export interface DayHours {
  closed: boolean;
  open?: string;
  close?: string;
}

/** Response of GET and PUT /v1/company/business-settings. */
export interface BusinessSettings {
  /** Sunday first; null until the company sets them. */
  hours: DayHours[] | null;
  tax: {
    label: string;
    /** The company's own default rate in basis points (825 = 8.25%); null for none. */
    defaultRateBp: number | null;
    registration: string | null;
    pricesIncludeTax: boolean;
  };
  formats: {
    currency: Currency;
    dateFormat: DateFormat;
    /** 0 = Sunday, 1 = Monday. */
    weekStartsOn: 0 | 1;
  };
}

export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
