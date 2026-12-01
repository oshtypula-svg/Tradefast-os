import { COMPANY_ROLES, HVAC_CATEGORIES, INTERFACE_MODES } from "@tradefast/types";
import { z } from "zod";

/** True for IANA time zone names the runtime knows, such as America/Chicago. */
export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value.includes("/") || value === "UTC";
  } catch {
    return false;
  }
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Use a two-letter country code");

export const hvacCategory = z.enum(HVAC_CATEGORIES);
export const companyRole = z.enum(COMPANY_ROLES);

/** Limits mirror the checks on public.companies. */
export const companyName = z
  .string()
  .trim()
  .min(1, "Enter the company name")
  .max(120, "Use 120 characters or fewer");

export const timeZone = z.string().refine(isTimeZone, "Choose a time zone");

export const categories = z
  .array(hvacCategory)
  .min(1, "Choose at least one kind of work")
  .max(4)
  .refine((list) => new Set(list).size === list.length, "Each kind of work can be chosen once");

export const companyProfileInput = z.object({
  name: companyName,
  legalName: optionalText(200),
  timeZone,
  categories,
  addressLine1: optionalText(200),
  addressLine2: optionalText(200),
  city: optionalText(100),
  region: optionalText(100),
  postalCode: optionalText(20),
  countryCode,
});
export type CompanyProfileInput = z.infer<typeof companyProfileInput>;

/** New company setup: the profile without the legal name; country defaults to US. */
export const createCompanyInput = companyProfileInput
  .omit({ legalName: true })
  .extend({ countryCode: countryCode.default("US") });
export type CreateCompanyInput = z.infer<typeof createCompanyInput>;

/** Inviting someone to the company. */
export const inviteInput = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Use 254 characters or fewer")
    .pipe(z.email("Enter a valid email address")),
  role: companyRole,
  customRoleId: z.uuid().nullish(),
});
export type InviteInput = z.infer<typeof inviteInput>;

/** The secret part of an invite link: 43 base64url characters. */
export const inviteToken = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, "This invite link isn't complete");
export const inviteTokenInput = z.object({ token: inviteToken });

/** A change to one person on the team. Send only what changes. */
export const memberUpdateInput = z
  .object({
    role: companyRole.optional(),
    customRoleId: z.uuid().nullish(),
    status: z.enum(["active", "suspended", "removed"]).optional(),
    /** null goes back to the role's scope. */
    recordScope: z.enum(["all", "assigned"]).nullish(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Nothing to change",
    path: ["form"],
  })
  .refine((v) => v.customRoleId === undefined || v.role !== undefined, {
    message: "Choose the role the custom role is made from",
    path: ["role"],
  });
export type MemberUpdateInput = z.infer<typeof memberUpdateInput>;

/** A permission key such as "jobs.edit". The database checks it exists. */
export const permissionKey = z
  .string()
  .max(64)
  .regex(/^[a-z]+(?:_[a-z]+)*\.[a-z]+(?:_[a-z]+)*$/, "Unknown permission");

/** Grant or deny one permission for one person; null goes back to the role. */
export const memberOverrideInput = z.object({ effect: z.enum(["grant", "deny"]).nullable() });

const limitMinor = z
  .number()
  .int("Use whole cents")
  .min(0, "Use 0 or more")
  .max(100_000_000_00, "That's too large")
  .nullable();

/** A company's own role, made from a built-in role (never owner). */
export const customRoleInput = z.object({
  name: z.string().trim().min(1, "Give the role a name").max(60, "Use 60 characters or fewer"),
  basedOn: companyRole.exclude(["owner"], { error: "Custom roles can't be made from owner" }),
  permissions: z.array(permissionKey).max(200),
  recordScope: z.enum(["all", "assigned"]),
  limits: z.object({
    spendMinor: limitMinor,
    refundMinor: limitMinor,
    /** Basis points: 1000 = 10%. */
    discountBp: z.number().int().min(0).max(10_000, "Use 100% or less").nullable(),
  }),
});
export type CustomRoleInput = z.infer<typeof customRoleInput>;

/** One ZIP or postal code, upper case. */
export const postalCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9 -]{1,8}[A-Z0-9]$/, "Use ZIP or postal codes like 78701 or K1A 0B1");

/** ZIP or postal codes, typed one per line or separated by commas. */
export const postalCodeList = z
  .string()
  .max(3000, "That's too many codes")
  .transform((v) => [
    ...new Set(
      v
        .split(/[\n,;]+/)
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean),
    ),
  ])
  .pipe(z.array(postalCode).max(200, "Use 200 codes or fewer"));

export const companyServicesInput = z.object({
  categories,
  serviceRadiusMiles: z
    .number()
    .int("Use whole miles")
    .min(1, "Use 1 mile or more")
    .max(500, "Use 500 miles or fewer")
    .nullable(),
  servicePostalCodes: z
    .array(postalCode)
    .max(200, "Use 200 codes or fewer")
    .transform((list) => [...new Set(list)]),
});
export type CompanyServicesInput = z.infer<typeof companyServicesInput>;

export const companySettingsInput = z.object({
  phone: z
    .string()
    .trim()
    .max(30, "Use 30 characters or fewer")
    .regex(/^$|^[+0-9 ().-]{7,30}$/, "Use digits, spaces and + ( ) - only")
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.union([z.literal(""), z.email("Enter a valid email address")]))
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  website: z
    .string()
    .trim()
    .max(200, "Use 200 characters or fewer")
    .transform((v) => (v === "" || /^https?:\/\//i.test(v) ? v : `https://${v}`))
    .pipe(z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a web address" })]))
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  units: z.enum(["imperial", "metric"]),
});
export type CompanySettingsInput = z.infer<typeof companySettingsInput>;

export const onboardingStepInput = z.object({
  status: z.enum(["done", "skipped"]).nullable(),
});

/** PUT /v1/workspace: the person's own mode; null goes back to their role's default. */
export const interfaceModeInput = z.object({
  mode: z.enum(INTERFACE_MODES, { error: "Choose Simple, Professional or Advanced" }).nullable(),
});
export type InterfaceModeInput = z.infer<typeof interfaceModeInput>;
