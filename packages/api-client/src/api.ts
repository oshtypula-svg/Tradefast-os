import type {
  BusinessSettings,
  ApiErrorCode,
  CurrentCompany,
  Me,
  InvitePreview,
  MemberAccess,
  Onboarding,
  OnboardingStatus,
  OnboardingStep,
  NewRecoveryCodes,
  RecoveryCodesStatus,
  SentInvite,
  SessionInfo,
  TeamOverview,
  ImportRun,
  InterfaceMode,
  WorkspacePreferences,
} from "@tradefast/types";
import type {
  CompanyProfileInput,
  CreateCompanyInput,
  CompanyServicesInput,
  BusinessSettingsInput,
  CompanySettingsInput,
  CustomRoleInput,
  ImportRequestInput,
  InviteInput,
  MemberUpdateInput,
} from "@tradefast/validation";
import type { CustomRoleSummary, EffectivePermissions } from "@tradefast/permissions";
import { API_ERROR_CODES } from "@tradefast/types";

/** A company with what the caller may do in it. */
export interface CompanyWithAccess extends CurrentCompany {
  access: EffectivePermissions;
}

/** An error from the TradeFast API, or from failing to reach it. */
export class ApiClientError extends Error {
  constructor(
    readonly code: ApiErrorCode | "network_error",
    readonly status: number,
    readonly requestId: string | null = null,
    /** For invalid_input: one message per field. */
    readonly fields: Record<string, string> = {},
  ) {
    super(code);
    this.name = "ApiClientError";
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns a fresh access token, or null when signed out. */
  getAccessToken: () => Promise<string | null>;
  /** Called when the API says the session is no longer valid. */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
}

export interface ApiClient {
  me(): Promise<Me>;
  company(companyId: string): Promise<CompanyWithAccess>;
  /** What the caller may do in the company. The server checks again on every request. */
  permissions(companyId: string): Promise<EffectivePermissions>;
  /**
   * Sets up a company owned by the caller. Pass the same requestKey when
   * retrying, so a repeated request never makes a second company.
   */
  createCompany(input: CreateCompanyInput, requestKey: string): Promise<CompanyWithAccess>;
  updateCompany(companyId: string, input: CompanyProfileInput): Promise<CompanyWithAccess>;
  /** Devices signed in to the person's account. */
  sessions(): Promise<SessionInfo[]>;
  /** Signs one device out. Its tokens stop working at once. */
  revokeSession(sessionId: string): Promise<void>;
  /** Unused two-step recovery codes left. */
  recoveryCodesLeft(): Promise<number>;
  /** Replaces the recovery codes and returns the new ones, to show once. */
  createRecoveryCodes(): Promise<string[]>;
  /**
   * Uses a recovery code after a password sign-in. The account's authenticator
   * apps are removed, so refresh the session and set up a new one.
   */
  useRecoveryCode(code: string): Promise<void>;
  /** Members, open invites and seats. Needs team.view. */
  team(companyId: string): Promise<TeamOverview>;
  /** Invites someone. Pass the same requestKey when retrying. */
  invite(companyId: string, input: InviteInput, requestKey: string): Promise<SentInvite>;
  /** Sends a new link; the old one stops working. */
  resendInvite(companyId: string, inviteId: string): Promise<SentInvite>;
  cancelInvite(companyId: string, inviteId: string): Promise<void>;
  /** What an invite link is for. Works signed out. */
  previewInvite(token: string): Promise<InvitePreview>;
  /** Joins the company. Returns its id. */
  acceptInvite(token: string): Promise<string>;
  /** One person's role, status, scope and permissions. Needs team.manage. */
  member(companyId: string, membershipId: string): Promise<MemberAccess>;
  /** Changes role, record scope and status. Returns the person's access after. */
  updateMember(
    companyId: string,
    membershipId: string,
    input: MemberUpdateInput,
  ): Promise<MemberAccess>;
  /** Grants or denies one permission for one person; null goes back to the role. */
  setMemberOverride(
    companyId: string,
    membershipId: string,
    permission: string,
    effect: "grant" | "deny" | null,
  ): Promise<MemberAccess>;
  /** The company's own roles. Needs team.view. */
  roles(companyId: string): Promise<CustomRoleSummary[]>;
  /** Makes a role. Pass the same requestKey when retrying. Needs roles.manage. */
  createRole(
    companyId: string,
    input: CustomRoleInput,
    requestKey: string,
  ): Promise<CustomRoleSummary>;
  updateRole(companyId: string, roleId: string, input: CustomRoleInput): Promise<CustomRoleSummary>;
  /** Deletes a role; its people keep the built-in role it was made from. */
  deleteRole(companyId: string, roleId: string): Promise<void>;
  /** Setup progress, service area and settings. Needs company.edit. */
  onboarding(companyId: string): Promise<Onboarding>;
  /** Saves the kinds of work and service area, and finishes that step. */
  saveServices(companyId: string, input: CompanyServicesInput): Promise<Onboarding>;
  /** Saves contact details and units, and finishes that step. */
  saveSettings(companyId: string, input: CompanySettingsInput): Promise<Onboarding>;
  /** Business hours, tax and formats. Any member can read them. */
  businessSettings(companyId: string): Promise<BusinessSettings>;
  /** Saves business hours, tax and formats. Needs company.edit. */
  saveBusinessSettings(companyId: string, input: BusinessSettingsInput): Promise<BusinessSettings>;
  /** Marks a step done or skipped; null puts it back on the checklist. */
  setOnboardingStep(
    companyId: string,
    step: Exclude<OnboardingStep, "company">,
    status: OnboardingStatus | null,
  ): Promise<Onboarding>;
  /** The caller's workspace and interface mode in the company. */
  workspace(companyId: string): Promise<WorkspacePreferences>;
  /** Sets the caller's own interface mode; null goes back to their role's default. */
  setInterfaceMode(companyId: string, mode: InterfaceMode | null): Promise<WorkspacePreferences>;
  /** The company's import runs, newest first. Needs data.import. */
  imports(companyId: string): Promise<ImportRun[]>;
  /** One run with its refused lines. */
  importRun(companyId: string, runId: string): Promise<ImportRun>;
  /** Imports mapped rows. A retry with the same key returns the same run. */
  createImport(
    companyId: string,
    input: ImportRequestInput,
    requestKey: string,
  ): Promise<ImportRun>;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  companyId?: string;
  body?: unknown;
  idempotencyKey?: string;
  /** Send without a token when signed out, instead of failing. */
  optionalAuth?: boolean;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const base = options.baseUrl.replace(/\/$/, "");

  async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const token = await options.getAccessToken();
    if (!token && !opts.optionalAuth) {
      options.onUnauthorized?.();
      throw new ApiClientError("unauthenticated", 401);
    }
    const headers: Record<string, string> = { accept: "application/json" };
    if (token) headers["authorization"] = `Bearer ${token}`;
    if (opts.companyId) headers["x-company-id"] = opts.companyId;
    if (opts.idempotencyKey) headers["idempotency-key"] = opts.idempotencyKey;
    if (opts.body !== undefined) headers["content-type"] = "application/json";

    let response: Response;
    try {
      response = await doFetch(`${base}${path}`, {
        method: opts.method ?? "GET",
        headers,
        ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
      });
    } catch {
      throw new ApiClientError("network_error", 0);
    }
    const requestId = response.headers.get("x-request-id");
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        fields?: Record<string, string>;
      } | null;
      const code = (API_ERROR_CODES as readonly string[]).includes(body?.error ?? "")
        ? (body?.error as ApiErrorCode)
        : "internal_error";
      if (response.status === 401) options.onUnauthorized?.();
      throw new ApiClientError(code, response.status, requestId, body?.fields ?? {});
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  return {
    me: () => request<Me>("/v1/me"),
    company: (companyId) => request<CompanyWithAccess>("/v1/company", { companyId }),
    permissions: async (companyId) =>
      (await request<{ access: EffectivePermissions }>("/v1/permissions", { companyId })).access,
    createCompany: (input, requestKey) =>
      request<CompanyWithAccess>("/v1/companies", {
        method: "POST",
        body: input,
        idempotencyKey: requestKey,
      }),
    updateCompany: (companyId, input) =>
      request<CompanyWithAccess>("/v1/company", { method: "PATCH", companyId, body: input }),
    sessions: async () => (await request<{ sessions: SessionInfo[] }>("/v1/sessions")).sessions,
    revokeSession: (sessionId) =>
      request<void>(`/v1/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }),
    recoveryCodesLeft: async () => (await request<RecoveryCodesStatus>("/v1/recovery-codes")).left,
    createRecoveryCodes: async () =>
      (await request<NewRecoveryCodes>("/v1/recovery-codes", { method: "POST" })).codes,
    useRecoveryCode: (code) =>
      request<void>("/v1/recovery-codes/use", { method: "POST", body: { code } }),
    team: (companyId) => request<TeamOverview>("/v1/team", { companyId }),
    invite: (companyId, input, requestKey) =>
      request<SentInvite>("/v1/invites", {
        method: "POST",
        companyId,
        body: input,
        idempotencyKey: requestKey,
      }),
    resendInvite: (companyId, inviteId) =>
      request<SentInvite>(`/v1/invites/${encodeURIComponent(inviteId)}/resend`, {
        method: "POST",
        companyId,
        body: {},
      }),
    cancelInvite: (companyId, inviteId) =>
      request<void>(`/v1/invites/${encodeURIComponent(inviteId)}`, { method: "DELETE", companyId }),
    previewInvite: async (token) =>
      (
        await request<{ invite: InvitePreview }>("/v1/invites/preview", {
          method: "POST",
          body: { token },
          optionalAuth: true,
        })
      ).invite,
    acceptInvite: async (token) =>
      (
        await request<{ companyId: string }>("/v1/invites/accept", {
          method: "POST",
          body: { token },
        })
      ).companyId,
    member: async (companyId, membershipId) =>
      (
        await request<{ member: MemberAccess }>(
          `/v1/team/members/${encodeURIComponent(membershipId)}`,
          { companyId },
        )
      ).member,
    updateMember: async (companyId, membershipId, input) =>
      (
        await request<{ member: MemberAccess }>(
          `/v1/team/members/${encodeURIComponent(membershipId)}`,
          { method: "PATCH", companyId, body: input },
        )
      ).member,
    setMemberOverride: async (companyId, membershipId, permission, effect) =>
      (
        await request<{ member: MemberAccess }>(
          `/v1/team/members/${encodeURIComponent(membershipId)}/overrides/${encodeURIComponent(permission)}`,
          { method: "PUT", companyId, body: { effect } },
        )
      ).member,
    roles: async (companyId) =>
      (await request<{ roles: CustomRoleSummary[] }>("/v1/roles", { companyId })).roles,
    createRole: async (companyId, input, requestKey) =>
      (
        await request<{ role: CustomRoleSummary }>("/v1/roles", {
          method: "POST",
          companyId,
          body: input,
          idempotencyKey: requestKey,
        })
      ).role,
    updateRole: async (companyId, roleId, input) =>
      (
        await request<{ role: CustomRoleSummary }>(`/v1/roles/${encodeURIComponent(roleId)}`, {
          method: "PUT",
          companyId,
          body: input,
        })
      ).role,
    deleteRole: (companyId, roleId) =>
      request<void>(`/v1/roles/${encodeURIComponent(roleId)}`, { method: "DELETE", companyId }),
    onboarding: async (companyId) =>
      (await request<{ onboarding: Onboarding }>("/v1/onboarding", { companyId })).onboarding,
    saveServices: async (companyId, input) =>
      (
        await request<{ onboarding: Onboarding }>("/v1/company/services", {
          method: "PUT",
          companyId,
          body: input,
        })
      ).onboarding,
    saveSettings: async (companyId, input) =>
      (
        await request<{ onboarding: Onboarding }>("/v1/company/settings", {
          method: "PUT",
          companyId,
          body: input,
        })
      ).onboarding,
    businessSettings: async (companyId) =>
      (
        await request<{ settings: BusinessSettings }>("/v1/company/business-settings", {
          companyId,
        })
      ).settings,
    saveBusinessSettings: async (companyId, input) =>
      (
        await request<{ settings: BusinessSettings }>("/v1/company/business-settings", {
          method: "PUT",
          companyId,
          body: input,
        })
      ).settings,
    setOnboardingStep: async (companyId, step, status) =>
      (
        await request<{ onboarding: Onboarding }>(`/v1/onboarding/${step}`, {
          method: "PUT",
          companyId,
          body: { status },
        })
      ).onboarding,
    workspace: async (companyId) =>
      (await request<{ workspace: WorkspacePreferences }>("/v1/workspace", { companyId }))
        .workspace,
    setInterfaceMode: async (companyId, mode) =>
      (
        await request<{ workspace: WorkspacePreferences }>("/v1/workspace", {
          method: "PUT",
          companyId,
          body: { mode },
        })
      ).workspace,
    imports: async (companyId) =>
      (await request<{ imports: ImportRun[] }>("/v1/imports", { companyId })).imports,
    importRun: async (companyId, runId) =>
      (
        await request<{ import: ImportRun }>(`/v1/imports/${encodeURIComponent(runId)}`, {
          companyId,
        })
      ).import,
    createImport: async (companyId, input, requestKey) =>
      (
        await request<{ import: ImportRun }>("/v1/imports", {
          method: "POST",
          companyId,
          body: input,
          idempotencyKey: requestKey,
        })
      ).import,
  };
}
