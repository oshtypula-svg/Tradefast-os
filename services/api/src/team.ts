import type {
  CompanyRole,
  CompanySeats,
  InvitePreview,
  MemberAccess,
  MembershipStatus,
  TeamInvite,
  TeamMember,
} from "@tradefast/types";
import type { CustomRoleSummary } from "@tradefast/permissions";
import type { CustomRoleInput } from "@tradefast/validation";
import { ApiError } from "./http";

/**
 * The team, invites and seats, read and changed as the signed-in person so
 * the database checks permissions too.
 */
export interface TeamStore {
  members(token: string, companyId: string): Promise<TeamMember[]>;
  invites(token: string, companyId: string): Promise<TeamInvite[]>;
  seats(token: string, companyId: string): Promise<CompanySeats | null>;
  createInvite(
    token: string,
    companyId: string,
    input: { email: string; role: CompanyRole; customRoleId?: string | null | undefined },
    requestKey: string,
  ): Promise<{ id: string; token: string }>;
  resendInvite(
    token: string,
    inviteId: string,
  ): Promise<{ id: string; token: string; email: string }>;
  cancelInvite(token: string, inviteId: string): Promise<void>;
  /** Anyone with the invite token; no sign-in needed. */
  previewInvite(inviteToken: string): Promise<InvitePreview | null>;
  acceptInvite(token: string, inviteToken: string): Promise<string>;
  /** Null when there's no such person or the caller can't manage the team. */
  memberAccess(token: string, membershipId: string): Promise<MemberAccess | null>;
  changeMemberRole(
    token: string,
    membershipId: string,
    role: CompanyRole,
    customRoleId: string | null,
  ): Promise<void>;
  setMemberStatus(token: string, membershipId: string, status: MembershipStatus): Promise<void>;
  setMemberScope(
    token: string,
    membershipId: string,
    scope: "all" | "assigned" | null,
  ): Promise<void>;
  setMemberOverride(
    token: string,
    membershipId: string,
    permission: string,
    effect: "grant" | "deny" | null,
  ): Promise<void>;
  /** The company's custom roles; empty for people who can't see the team. */
  roles(token: string, companyId: string): Promise<CustomRoleSummary[]>;
  /** Makes (roleId null) or changes a custom role. Returns its id. */
  saveRole(
    token: string,
    companyId: string,
    roleId: string | null,
    input: CustomRoleInput,
    requestKey: string | null,
  ): Promise<string>;
  deleteRole(token: string, companyId: string, roleId: string): Promise<void>;
}

interface PostgrestError {
  code?: string;
  message?: string;
}

/** Turns a database refusal into the API's error codes. */
function mapError(status: number, body: PostgrestError): ApiError {
  const message = body.message ?? "";
  if (message === "seat_limit" || body.code === "PT402") return new ApiError("seat_limit_reached");
  if (message === "already_member") return new ApiError("already_on_team");
  if (message === "already_invited") return new ApiError("already_invited");
  if (message === "member_not_found") return new ApiError("member_not_found");
  if (message === "role_not_found") return new ApiError("role_not_found");
  if (message === "role_name_taken") return new ApiError("role_name_taken");
  if (body.code === "23514")
    return new ApiError("invalid_input", {
      basedOn: "People have this role, so it can't move to another built-in role.",
    });
  if (message === "invite_not_found" || body.code === "P0002")
    return new ApiError("invite_not_found");
  if (message === "invite_closed") return new ApiError("invite_closed");
  if (message === "invite_wrong_account") return new ApiError("invite_wrong_account");
  if (status === 401) return new ApiError("invalid_token");
  if (body.code === "42501") return new ApiError("not_allowed");
  if (body.code === "22023") {
    if (message.startsWith("Invite a removed"))
      return new ApiError("invalid_input", { status: message });
    if (message === "Unknown permission")
      return new ApiError("invalid_input", { permission: "Unknown permission" });
    if (message.startsWith("Custom roles can't"))
      return new ApiError("invalid_input", { basedOn: message });
    return new ApiError("invalid_input", { role: "That role can't be used here." });
  }
  return new ApiError("upstream_unavailable");
}

interface MemberRow {
  membership_id: string;
  user_id: string;
  display_name: string;
  email: string;
  role: CompanyRole;
  custom_role_id: string | null;
  custom_role_name: string | null;
  status: TeamMember["status"];
  joined_at: string;
}

interface InviteRow {
  id: string;
  email: string;
  role: CompanyRole;
  custom_role_id: string | null;
  status: TeamInvite["status"];
  expires_at: string;
  sent_count: number;
  last_sent_at: string;
  created_at: string;
}

export function supabaseTeamStore(options: {
  url: string;
  publishableKey: string;
  fetch?: typeof fetch;
}): TeamStore {
  const doFetch = options.fetch ?? fetch;

  async function call<T>(path: string, token: string | null, init: RequestInit = {}): Promise<T> {
    let response: Response;
    try {
      response = await doFetch(`${options.url}/rest/v1/${path}`, {
        ...init,
        headers: {
          apikey: options.publishableKey,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          accept: "application/json",
          "content-type": "application/json",
        },
      });
    } catch {
      throw new ApiError("upstream_unavailable");
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as PostgrestError;
      throw mapError(response.status, body);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  const rpc = <T>(name: string, token: string | null, body: unknown) =>
    call<T>(`rpc/${name}`, token, { method: "POST", body: JSON.stringify(body) });

  return {
    async members(token, companyId) {
      const rows = await rpc<MemberRow[]>("team_members", token, { target_company: companyId });
      return rows.map((r) => ({
        membershipId: r.membership_id,
        userId: r.user_id,
        displayName: r.display_name,
        email: r.email,
        role: r.role,
        customRoleId: r.custom_role_id,
        customRoleName: r.custom_role_name,
        status: r.status,
        joinedAt: r.joined_at,
      }));
    },
    async invites(token, companyId) {
      const query = new URLSearchParams({
        select: "id,email,role,custom_role_id,status,expires_at,sent_count,last_sent_at,created_at",
        company_id: `eq.${companyId}`,
        status: "eq.pending",
        order: "created_at.desc",
      });
      const rows = await call<InviteRow[]>(`company_invites?${query}`, token);
      return rows.map((r) => ({
        id: r.id,
        email: r.email,
        role: r.role,
        customRoleId: r.custom_role_id,
        status: r.status,
        expiresAt: r.expires_at,
        sentCount: r.sent_count,
        lastSentAt: r.last_sent_at,
        createdAt: r.created_at,
      }));
    },
    seats: (token, companyId) =>
      rpc<CompanySeats | null>("company_seats", token, { target_company: companyId }),
    createInvite: (token, companyId, input, requestKey) =>
      rpc("create_invite", token, {
        target_company: companyId,
        invite_email: input.email,
        invite_role: input.role,
        invite_custom_role: input.customRoleId ?? null,
        invite_request_key: requestKey,
      }),
    resendInvite: (token, inviteId) => rpc("resend_invite", token, { target_invite: inviteId }),
    cancelInvite: async (token, inviteId) => {
      await rpc<null>("cancel_invite", token, { target_invite: inviteId });
    },
    previewInvite: (inviteToken) =>
      rpc<InvitePreview | null>("invite_preview", null, { invite_token: inviteToken }),
    acceptInvite: (token, inviteToken) =>
      rpc<string>("accept_invite", token, { invite_token: inviteToken }),
    memberAccess: (token, membershipId) =>
      rpc<MemberAccess | null>("member_access", token, { target_membership: membershipId }),
    changeMemberRole: async (token, membershipId, role, customRoleId) => {
      await rpc<null>("change_member_role", token, {
        target_membership: membershipId,
        new_role: role,
        new_custom_role: customRoleId,
      });
    },
    setMemberStatus: async (token, membershipId, status) => {
      await rpc<null>("set_member_status", token, {
        target_membership: membershipId,
        new_status: status,
      });
    },
    setMemberScope: async (token, membershipId, scope) => {
      await rpc<null>("set_member_scope", token, {
        target_membership: membershipId,
        new_scope: scope,
      });
    },
    setMemberOverride: async (token, membershipId, permission, effect) => {
      await rpc<null>("set_member_override", token, {
        target_membership: membershipId,
        target_permission: permission,
        new_effect: effect,
      });
    },
    roles: (token, companyId) =>
      rpc<CustomRoleSummary[]>("company_roles", token, { target_company: companyId }),
    saveRole: (token, companyId, roleId, input, requestKey) =>
      rpc<string>("save_custom_role", token, {
        target_company: companyId,
        target_role: roleId,
        role_name: input.name,
        base: input.basedOn,
        role_permissions: input.permissions,
        scope: input.recordScope,
        spend_limit: input.limits.spendMinor,
        refund_limit: input.limits.refundMinor,
        discount_limit: input.limits.discountBp,
        request_key: requestKey,
      }),
    deleteRole: async (token, companyId, roleId) => {
      await rpc<null>("delete_custom_role", token, {
        target_company: companyId,
        target_role: roleId,
      });
    },
  };
}
