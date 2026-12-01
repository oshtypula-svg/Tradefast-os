import { ApiError, type ErrorCode } from "./http";
import {
  INTERFACE_MODES,
  type CompanyRole,
  type InterfaceMode,
  type Membership,
} from "@tradefast/types";
import { isPermission, type EffectivePermissions, type Permission } from "@tradefast/permissions";
import { isUuid, type Principal } from "./auth";

export type { CompanyRole, Membership } from "@tradefast/types";

/**
 * Reads data as the signed-in person. Implementations must pass the person's
 * own token so the database applies row-level security as a second check.
 */
export interface MembershipStore {
  listMemberships(principal: Principal, token: string): Promise<Membership[]>;
  /** What the caller may do in the company, worked out by the database. */
  permissions(token: string, companyId: string): Promise<EffectivePermissions | null>;
  /** The caller's own interface mode in the company; null uses the role's default. */
  interfaceMode(token: string, companyId: string): Promise<InterfaceMode | null>;
  setInterfaceMode(token: string, companyId: string, mode: InterfaceMode | null): Promise<void>;
}

/** Refuses the request unless the person has the permission. */
export function requirePermission(effective: EffectivePermissions, permission: Permission): void {
  if (!effective.permissions.includes(permission)) throw new ApiError("not_allowed");
}

/** Reads the requested company from the X-Company-Id header. */
export function requestedCompanyId(request: Request): string {
  const value = request.headers.get("x-company-id");
  if (!value) throw new ApiError("company_required");
  if (!isUuid(value)) throw new ApiError("invalid_company_id");
  return value.toLowerCase();
}

/**
 * Confirms on the server that the person is an active member of the company.
 * The company id from the client is only a request; this lookup decides.
 */
export async function requireMembership(
  store: MembershipStore,
  principal: Principal,
  token: string,
  companyId: string,
): Promise<Membership> {
  const memberships = await store.listMemberships(principal, token);
  const match = memberships.find((m) => m.companyId === companyId);
  if (!match) throw new ApiError("not_a_member" satisfies ErrorCode);
  return match;
}

interface MembershipRow {
  company_id: string;
  role: CompanyRole;
  companies: { name: string } | null;
}

/** MembershipStore backed by the Supabase Data API, called with the user's token. */
export function supabaseMembershipStore(options: {
  url: string;
  publishableKey: string;
  fetch?: typeof fetch;
}): MembershipStore {
  const doFetch = options.fetch ?? fetch;
  async function rpc(
    token: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await doFetch(`${options.url}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
          apikey: options.publishableKey,
          authorization: `Bearer ${token}`,
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify(args),
      });
    } catch {
      throw new ApiError("upstream_unavailable");
    }
    if (response.status === 401) throw new ApiError("invalid_token");
    if (response.status === 403) throw new ApiError("not_a_member");
    if (!response.ok) throw new ApiError("upstream_unavailable");
    return response;
  }
  return {
    async interfaceMode(token, companyId) {
      const response = await rpc(token, "my_interface_mode", { target_company: companyId });
      const value = (await response.json()) as unknown;
      return (INTERFACE_MODES as readonly unknown[]).includes(value)
        ? (value as InterfaceMode)
        : null;
    },
    async setInterfaceMode(token, companyId, mode) {
      await rpc(token, "set_interface_mode", { target_company: companyId, new_mode: mode });
    },
    async listMemberships(principal, token) {
      const query = new URLSearchParams({
        select: "company_id,role,companies(name)",
        user_id: `eq.${principal.userId}`,
        status: "eq.active",
        order: "created_at.asc",
      });
      let response: Response;
      try {
        response = await doFetch(`${options.url}/rest/v1/company_memberships?${query}`, {
          headers: {
            apikey: options.publishableKey,
            authorization: `Bearer ${token}`,
            accept: "application/json",
          },
        });
      } catch {
        throw new ApiError("upstream_unavailable");
      }
      if (response.status === 401) throw new ApiError("invalid_token");
      if (!response.ok) throw new ApiError("upstream_unavailable");
      const rows = (await response.json()) as MembershipRow[];
      return rows.map((row) => ({
        companyId: row.company_id,
        companyName: row.companies?.name ?? "",
        role: row.role,
      }));
    },
    async permissions(token, companyId) {
      let response: Response;
      try {
        response = await doFetch(`${options.url}/rest/v1/rpc/my_permissions`, {
          method: "POST",
          headers: {
            apikey: options.publishableKey,
            authorization: `Bearer ${token}`,
            accept: "application/json",
            "content-type": "application/json",
          },
          body: JSON.stringify({ target_company: companyId }),
        });
      } catch {
        throw new ApiError("upstream_unavailable");
      }
      if (response.status === 401) throw new ApiError("invalid_token");
      if (!response.ok) throw new ApiError("upstream_unavailable");
      const body = (await response.json()) as EffectivePermissions | null;
      if (!body) return null;
      // Keep only permissions this build knows, in case the database is newer.
      return { ...body, permissions: body.permissions.filter(isPermission) };
    },
  };
}
