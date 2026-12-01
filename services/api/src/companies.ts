import type { CompanyProfile, HvacCategory } from "@tradefast/types";
import type { CompanyProfileInput, CreateCompanyInput } from "@tradefast/validation";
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
  };
}
