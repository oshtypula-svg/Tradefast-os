import type {
  BusinessSettings,
  CompanyProfile,
  HvacCategory,
  MeasurementUnits,
  Onboarding,
  OnboardingStatus,
  OnboardingStep,
} from "@tradefast/types";
import type {
  BusinessSettingsInput,
  CompanyProfileInput,
  CompanyServicesInput,
  CompanySettingsInput,
  CreateCompanyInput,
} from "@tradefast/validation";
import { ApiError } from "./http";

/**
 * Reads and writes companies as the signed-in person. Implementations must
 * pass the person's own token so row-level security applies as well.
 */
export interface CompanyStore {
  /** Creates a company owned by the caller. The same key returns the same id. */
  create(token: string, input: CreateCompanyInput, requestKey: string): Promise<string>;
  get(token: string, companyId: string): Promise<CompanyProfile | null>;
  /** Returns null when the database refused the change (no rows updated). */
  update(
    token: string,
    companyId: string,
    input: CompanyProfileInput,
  ): Promise<CompanyProfile | null>;
  /** Null when the caller can't change the company. */
  onboarding(token: string, companyId: string): Promise<Onboarding | null>;
  /** Opening hours, tax defaults and formats; any member can read them. */
  businessSettings(token: string, companyId: string): Promise<BusinessSettings | null>;
  /** Returns false when the database refused the change. */
  saveBusinessSettings(
    token: string,
    companyId: string,
    input: BusinessSettingsInput,
  ): Promise<boolean>;
  /** Returns false when the database refused the change. */
  saveServices(token: string, companyId: string, input: CompanyServicesInput): Promise<boolean>;
  saveSettings(token: string, companyId: string, input: CompanySettingsInput): Promise<boolean>;
  setOnboardingStep(
    token: string,
    companyId: string,
    step: OnboardingStep,
    status: OnboardingStatus | null,
  ): Promise<void>;
}

interface BusinessRow {
  business_hours: BusinessSettings["hours"];
  tax_label: string;
  default_tax_rate_bp: number | null;
  tax_registration: string | null;
  prices_include_tax: boolean;
  currency: BusinessSettings["formats"]["currency"];
  date_format: BusinessSettings["formats"]["dateFormat"];
  week_starts_on: 0 | 1;
}

const BUSINESS_COLUMNS =
  "business_hours,tax_label,default_tax_rate_bp,tax_registration,prices_include_tax,currency,date_format,week_starts_on";

interface OnboardingRow {
  categories: HvacCategory[];
  service_radius_miles: number | null;
  service_postal_codes: string[];
  phone: string | null;
  contact_email: string | null;
  website: string | null;
  units: MeasurementUnits;
}

interface CompanyRow {
  id: string;
  name: string;
  legal_name: string | null;
  time_zone: string;
  categories: HvacCategory[];
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  country_code: string;
}

const COLUMNS =
  "id,name,legal_name,time_zone,categories,address_line1,address_line2,city,region,postal_code,country_code";

export function toProfile(row: CompanyRow): CompanyProfile {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name,
    timeZone: row.time_zone,
    categories: row.categories,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    region: row.region,
    postalCode: row.postal_code,
    countryCode: row.country_code,
  };
}

/** CompanyStore backed by the Supabase Data API, called with the user's token. */
export function supabaseCompanyStore(options: {
  url: string;
  publishableKey: string;
  fetch?: typeof fetch;
}): CompanyStore {
  const doFetch = options.fetch ?? fetch;

  async function call(path: string, token: string, init: RequestInit = {}): Promise<Response> {
    let response: Response;
    try {
      response = await doFetch(`${options.url}/rest/v1/${path}`, {
        ...init,
        headers: {
          apikey: options.publishableKey,
          authorization: `Bearer ${token}`,
          accept: "application/json",
          "content-type": "application/json",
          ...(init.headers as Record<string, string> | undefined),
        },
      });
    } catch {
      throw new ApiError("upstream_unavailable");
    }
    if (response.status === 401) throw new ApiError("invalid_token");
    // Constraint or validation failures that slipped past the shared schemas.
    if (response.status === 400 || response.status === 409) throw new ApiError("invalid_input");
    if (response.status === 403) throw new ApiError("not_allowed");
    if (!response.ok) throw new ApiError("upstream_unavailable");
    return response;
  }

  return {
    async create(token, input, requestKey) {
      const response = await call("rpc/create_company", token, {
        method: "POST",
        body: JSON.stringify({
          company_name: input.name,
          company_time_zone: input.timeZone,
          company_categories: input.categories,
          company_request_key: requestKey,
          company_address_line1: input.addressLine1 ?? null,
          company_address_line2: input.addressLine2 ?? null,
          company_city: input.city ?? null,
          company_region: input.region ?? null,
          company_postal_code: input.postalCode ?? null,
          company_country_code: input.countryCode,
        }),
      });
      return (await response.json()) as string;
    },

    async get(token, companyId) {
      const query = new URLSearchParams({ select: COLUMNS, id: `eq.${companyId}` });
      const rows = (await (await call(`companies?${query}`, token)).json()) as CompanyRow[];
      return rows[0] ? toProfile(rows[0]) : null;
    },

    async update(token, companyId, input) {
      const query = new URLSearchParams({ select: COLUMNS, id: `eq.${companyId}` });
      const response = await call(`companies?${query}`, token, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify({
          name: input.name,
          legal_name: input.legalName ?? null,
          time_zone: input.timeZone,
          categories: input.categories,
          address_line1: input.addressLine1 ?? null,
          address_line2: input.addressLine2 ?? null,
          city: input.city ?? null,
          region: input.region ?? null,
          postal_code: input.postalCode ?? null,
          country_code: input.countryCode,
        }),
      });
      const rows = (await response.json()) as CompanyRow[];
      return rows[0] ? toProfile(rows[0]) : null;
    },

    async onboarding(token, companyId) {
      const companyQuery = new URLSearchParams({
        select:
          "categories,service_radius_miles,service_postal_codes,phone,contact_email,website,units",
        id: `eq.${companyId}`,
      });
      const stepQuery = new URLSearchParams({
        select: "step,status",
        company_id: `eq.${companyId}`,
      });
      const [companies, steps] = await Promise.all([
        call(`companies?${companyQuery}`, token).then((r) => r.json() as Promise<OnboardingRow[]>),
        call(`company_onboarding?${stepQuery}`, token).then(
          (r) => r.json() as Promise<{ step: OnboardingStep; status: OnboardingStatus }[]>,
        ),
      ]);
      const c = companies[0];
      // Progress is only readable with company.edit; the company step always exists.
      if (!c || !steps.some((s) => s.step === "company")) return null;
      return {
        steps: Object.fromEntries(steps.map((s) => [s.step, s.status])),
        services: {
          categories: c.categories,
          serviceRadiusMiles: c.service_radius_miles,
          servicePostalCodes: c.service_postal_codes,
        },
        settings: {
          phone: c.phone,
          contactEmail: c.contact_email,
          website: c.website,
          units: c.units,
        },
      };
    },

    async saveServices(token, companyId, input) {
      const query = new URLSearchParams({ select: "id", id: `eq.${companyId}` });
      const response = await call(`companies?${query}`, token, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify({
          categories: input.categories,
          service_radius_miles: input.serviceRadiusMiles,
          service_postal_codes: input.servicePostalCodes,
        }),
      });
      return ((await response.json()) as unknown[]).length > 0;
    },

    async businessSettings(token, companyId) {
      const query = new URLSearchParams({ select: BUSINESS_COLUMNS, id: `eq.${companyId}` });
      const rows = (await (await call(`companies?${query}`, token)).json()) as BusinessRow[];
      const r = rows[0];
      if (!r) return null;
      return {
        hours: r.business_hours,
        tax: {
          label: r.tax_label,
          defaultRateBp: r.default_tax_rate_bp,
          registration: r.tax_registration,
          pricesIncludeTax: r.prices_include_tax,
        },
        formats: {
          currency: r.currency,
          dateFormat: r.date_format,
          weekStartsOn: r.week_starts_on,
        },
      };
    },

    async saveBusinessSettings(token, companyId, input) {
      const query = new URLSearchParams({ select: "id", id: `eq.${companyId}` });
      const response = await call(`companies?${query}`, token, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify({
          business_hours: input.hours,
          tax_label: input.tax.label,
          default_tax_rate_bp: input.tax.defaultRateBp,
          tax_registration: input.tax.registration,
          prices_include_tax: input.tax.pricesIncludeTax,
          currency: input.formats.currency,
          date_format: input.formats.dateFormat,
          week_starts_on: input.formats.weekStartsOn,
        }),
      });
      return ((await response.json()) as unknown[]).length > 0;
    },

    async saveSettings(token, companyId, input) {
      const query = new URLSearchParams({ select: "id", id: `eq.${companyId}` });
      const response = await call(`companies?${query}`, token, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify({
          phone: input.phone,
          contact_email: input.contactEmail,
          website: input.website,
          units: input.units,
        }),
      });
      return ((await response.json()) as unknown[]).length > 0;
    },

    async setOnboardingStep(token, companyId, step, status) {
      await call("rpc/set_onboarding_step", token, {
        method: "POST",
        body: JSON.stringify({
          target_company: companyId,
          target_step: step,
          new_status: status,
        }),
      });
    },
  };
}
