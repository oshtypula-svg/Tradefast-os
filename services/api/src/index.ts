/**
 * TradeFast API (Cloudflare Worker). Every route except /health needs a
 * verified Supabase access token. Company routes also need X-Company-Id, and
 * the server confirms membership before anything else runs.
 */
import {
  defaultInterfaceMode,
  workspaceForRole,
  type EffectivePermissions,
} from "@tradefast/permissions";
import {
  COMPANY_ROLE_LABELS,
  ONBOARDING_STEPS,
  requiresMfa,
  type OnboardingStep,
  type ImportRowError,
  type ImportRun,
  type TeamInvite,
  type WorkspacePreferences,
} from "@tradefast/types";
import {
  companyProfileInput,
  companyServicesInput,
  companySettingsInput,
  onboardingStepInput,
  interfaceModeInput,
  businessSettingsInput,
  checkInviteRows,
  importRequestInput,
  MAX_IMPORT_ROWS,
  rowErrors,
  createCompanyInput,
  fieldErrors,
  inviteInput,
  inviteTokenInput,
  customRoleInput,
  memberOverrideInput,
  memberUpdateInput,
  permissionKey,
  useRecoveryCodeInput,
} from "@tradefast/validation";
import { createRemoteJWKSet } from "jose";
import type { z } from "zod";
import { bearerToken, isUuid, verifyAccessToken, type Principal, type TokenVerifier } from "./auth";
import { supabaseCompanyStore, type CompanyStore } from "./companies";
import { inviteEmail, mailpitMailer, noMailer, type Mailer } from "./mail";
import { supabaseSessionStore, type SessionStore } from "./sessions";
import { supabaseTeamStore, type TeamStore } from "./team";
import { rowRequestKey, supabaseImportStore, type ImportStore } from "./imports";
import { ApiError, errorResponse, json, preflight, readJson, withCors } from "./http";
import {
  requestedCompanyId,
  requireMembership,
  requirePermission,
  supabaseMembershipStore,
  type Membership,
  type MembershipStore,
} from "./tenancy";

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  /** Comma-separated web origins allowed to call the API from a browser. */
  ALLOWED_ORIGINS?: string;
  /** The web app, for links in emails, such as http://localhost:3000. */
  APP_URL?: string;
  /** Local only: Mailpit's address, so invite emails land in its inbox. */
  MAIL_API_URL?: string;
  MAIL_FROM?: string;
}

export interface Deps {
  verifier: TokenVerifier;
  memberships: MembershipStore;
  companies: CompanyStore;
  sessions: SessionStore;
  team: TeamStore;
  imports: ImportStore;
  mailer: Mailer;
  /** Base of links in emails, without a trailing slash. */
  appUrl: string;
  allowedOrigins: readonly string[];
  newRequestId?: () => string;
}

interface Context {
  request: Request;
  requestId: string;
  deps: Deps;
}

async function authenticate(ctx: Context): Promise<{ principal: Principal; token: string }> {
  const token = bearerToken(ctx.request);
  const principal = await verifyAccessToken(token, ctx.deps.verifier);
  // The signature is fine, but the device may have been signed out since.
  if (!(await ctx.deps.sessions.isActive(token))) throw new ApiError("session_revoked");
  return { principal, token };
}

async function authenticateForCompany(ctx: Context): Promise<{
  principal: Principal;
  token: string;
  membership: Membership;
  access: EffectivePermissions;
}> {
  const { principal, token } = await authenticate(ctx);
  const companyId = requestedCompanyId(ctx.request);
  const membership = await requireMembership(ctx.deps.memberships, principal, token, companyId);
  // Owners and accountants work in the company only after two-step sign-in.
  if (requiresMfa(membership.role) && principal.aal !== "aal2") throw new ApiError("mfa_required");
  // The database works out the permissions; the API refuses early, and the
  // database's own policies check again.
  const access = await ctx.deps.memberships.permissions(token, companyId);
  if (!access) throw new ApiError("not_a_member");
  return { principal, token, membership, access };
}

async function parseBody<T extends z.ZodType>(ctx: Context, schema: T): Promise<z.infer<T>> {
  const result = schema.safeParse(await readJson(ctx.request));
  if (!result.success) throw new ApiError("invalid_input", fieldErrors(result.error));
  return result.data;
}

/** Retries of a create must carry the same Idempotency-Key (a UUID). */
function idempotencyKey(request: Request): string {
  const value = request.headers.get("idempotency-key");
  if (!value || !isUuid(value)) throw new ApiError("idempotency_key_required");
  return value.toLowerCase();
}

function inviteLink(ctx: Context, token: string): string {
  return `${ctx.deps.appUrl}/invite/${token}`;
}

/** Emails an invite. The link works without the email, so a failure is not an error. */
async function sendInvite(
  ctx: Context,
  input: { email: string; token: string; role: TeamInvite["role"] },
): Promise<{ link: string; emailSent: boolean }> {
  const link = inviteLink(ctx, input.token);
  const company = await ctx.deps.team.previewInvite(input.token);
  const emailSent = await ctx.deps.mailer.send(
    inviteEmail({
      to: input.email,
      companyName: company?.companyName ?? "a company",
      roleLabel: (company?.customRoleName ?? COMPANY_ROLE_LABELS[input.role]).toLowerCase(),
      invitedBy: company?.invitedBy ?? null,
      link,
    }),
  );
  return { link, emailSent };
}

type Handler = (ctx: Context, params: Record<string, string>) => Promise<Response>;

const routes: Record<string, Partial<Record<string, Handler>>> = {
  "/health": {
    GET: async (ctx) => json({ status: "ok", service: "tradefast-api" }, ctx.requestId),
  },
  // Who am I, and which companies can I work in?
  "/v1/me": {
    GET: async (ctx) => {
      const { principal, token } = await authenticate(ctx);
      const memberships = await ctx.deps.memberships.listMemberships(principal, token);
      return json(
        {
          user: { id: principal.userId, email: principal.email, aal: principal.aal },
          memberships,
        },
        ctx.requestId,
      );
    },
  },
  // Devices signed in to this account.
  "/v1/sessions": {
    GET: async (ctx) => {
      const { token } = await authenticate(ctx);
      return json({ sessions: await ctx.deps.sessions.list(token) }, ctx.requestId);
    },
  },
  // Sign one of them out.
  "/v1/sessions/:id": {
    DELETE: async (ctx, params) => {
      const { token } = await authenticate(ctx);
      const id = params["id"] ?? "";
      if (!isUuid(id)) throw new ApiError("not_found");
      if (!(await ctx.deps.sessions.revoke(token, id.toLowerCase()))) {
        throw new ApiError("not_found");
      }
      return new Response(null, { status: 204, headers: { "x-request-id": ctx.requestId } });
    },
  },
  // Two-step recovery codes: how many are left, and making a new set.
  "/v1/recovery-codes": {
    GET: async (ctx) => {
      const { token } = await authenticate(ctx);
      return json({ left: await ctx.deps.sessions.recoveryCodesLeft(token) }, ctx.requestId);
    },
    POST: async (ctx) => {
      const { principal, token } = await authenticate(ctx);
      if (principal.aal !== "aal2") throw new ApiError("mfa_required");
      const codes = await ctx.deps.sessions.createRecoveryCodes(token);
      return json({ codes }, ctx.requestId, 201);
    },
  },
  // Lost authenticator app: a right code removes the apps so a new one can be set up.
  "/v1/recovery-codes/use": {
    POST: async (ctx) => {
      const { token } = await authenticate(ctx);
      const { code } = await parseBody(ctx, useRecoveryCodeInput);
      if (!(await ctx.deps.sessions.useRecoveryCode(token, code))) {
        throw new ApiError("invalid_input", { code: "That code is wrong or already used." });
      }
      return new Response(null, { status: 204, headers: { "x-request-id": ctx.requestId } });
    },
  },
  // Set up a new company. The caller becomes its owner.
  "/v1/companies": {
    POST: async (ctx) => {
      const { token } = await authenticate(ctx);
      const key = idempotencyKey(ctx.request);
      const input = await parseBody(ctx, createCompanyInput);
      const id = await ctx.deps.companies.create(token, input, key);
      const company = await ctx.deps.companies.get(token, id);
      const access = await ctx.deps.memberships.permissions(token, id);
      if (!company || !access) throw new ApiError("upstream_unavailable");
      return json({ company, role: "owner", access }, ctx.requestId, 201);
    },
  },
  // The company named in X-Company-Id, if the caller belongs to it.
  "/v1/company": {
    GET: async (ctx) => {
      const { token, membership, access } = await authenticateForCompany(ctx);
      const company = await ctx.deps.companies.get(token, membership.companyId);
      if (!company) throw new ApiError("not_a_member");
      return json({ company, role: membership.role, access }, ctx.requestId);
    },
    PATCH: async (ctx) => {
      const { token, membership, access } = await authenticateForCompany(ctx);
      requirePermission(access, "company.edit");
      const input = await parseBody(ctx, companyProfileInput);
      const company = await ctx.deps.companies.update(token, membership.companyId, input);
      if (!company) throw new ApiError("not_allowed");
      return json({ company, role: membership.role, access }, ctx.requestId);
    },
  },
  // Onboarding progress, with the service area and settings it fills in.
  "/v1/onboarding": {
    GET: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "company.edit");
      return json(
        { onboarding: await loadOnboarding(ctx, token, membership.companyId) },
        ctx.requestId,
      );
    },
  },
  // Done, skipped, or back on the list (status null). Safe to repeat.
  "/v1/onboarding/:step": {
    PUT: async (ctx, params) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "company.edit");
      const step = params["step"] ?? "";
      if (!isOnboardingStep(step) || step === "company") throw new ApiError("not_found");
      const { status } = await parseBody(ctx, onboardingStepInput);
      await ctx.deps.companies.setOnboardingStep(token, membership.companyId, step, status);
      return json(
        { onboarding: await loadOnboarding(ctx, token, membership.companyId) },
        ctx.requestId,
      );
    },
  },
  // The kinds of work and the area served. Saving finishes that step.
  "/v1/company/services": {
    PUT: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "company.edit");
      const input = await parseBody(ctx, companyServicesInput);
      if (!(await ctx.deps.companies.saveServices(token, membership.companyId, input))) {
        throw new ApiError("not_allowed");
      }
      await ctx.deps.companies.setOnboardingStep(token, membership.companyId, "services", "done");
      return json(
        { onboarding: await loadOnboarding(ctx, token, membership.companyId) },
        ctx.requestId,
      );
    },
  },
  // Contact details and units. Saving finishes that step.
  "/v1/company/settings": {
    PUT: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "company.edit");
      const input = await parseBody(ctx, companySettingsInput);
      if (!(await ctx.deps.companies.saveSettings(token, membership.companyId, input))) {
        throw new ApiError("not_allowed");
      }
      await ctx.deps.companies.setOnboardingStep(token, membership.companyId, "settings", "done");
      return json(
        { onboarding: await loadOnboarding(ctx, token, membership.companyId) },
        ctx.requestId,
      );
    },
  },
  // Opening hours, tax defaults and number formats. Everyone in the company
  // reads them (documents and schedules use them); company.edit changes them.
  "/v1/company/business-settings": {
    GET: async (ctx) => {
      const { token, membership } = await authenticateForCompany(ctx);
      const settings = await ctx.deps.companies.businessSettings(token, membership.companyId);
      if (!settings) throw new ApiError("not_a_member");
      return json({ settings }, ctx.requestId);
    },
    PUT: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "company.edit");
      const input = await parseBody(ctx, businessSettingsInput);
      if (!(await ctx.deps.companies.saveBusinessSettings(token, membership.companyId, input))) {
        throw new ApiError("not_allowed");
      }
      const settings = await ctx.deps.companies.businessSettings(token, membership.companyId);
      return json({ settings }, ctx.requestId);
    },
  },
  // The team: members, open invites and seats.
  "/v1/team": {
    GET: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "team.view");
      const canSeeInvites =
        access.permissions.includes("team.invite") || access.permissions.includes("team.manage");
      const [members, invites, seats] = await Promise.all([
        ctx.deps.team.members(token, membership.companyId),
        canSeeInvites ? ctx.deps.team.invites(token, membership.companyId) : Promise.resolve([]),
        ctx.deps.team.seats(token, membership.companyId),
      ]);
      if (!seats) throw new ApiError("not_allowed");
      return json({ members, invites, seats }, ctx.requestId);
    },
  },
  // Invite someone by email. Retries carry the same Idempotency-Key.
  "/v1/invites": {
    POST: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "team.invite");
      const key = idempotencyKey(ctx.request);
      const input = await parseBody(ctx, inviteInput);
      const made = await ctx.deps.team.createInvite(token, membership.companyId, input, key);
      const sent = await sendInvite(ctx, {
        email: input.email,
        token: made.token,
        role: input.role,
      });
      return json({ id: made.id, email: input.email, ...sent }, ctx.requestId, 201);
    },
  },
  // Send again with a new link; the old link stops working.
  "/v1/invites/:id/resend": {
    POST: async (ctx, params) => {
      const { token, access } = await authenticateForCompany(ctx);
      requirePermission(access, "team.invite");
      const id = params["id"] ?? "";
      if (!isUuid(id)) throw new ApiError("invite_not_found");
      const again = await ctx.deps.team.resendInvite(token, id.toLowerCase());
      const preview = await ctx.deps.team.previewInvite(again.token);
      const sent = await sendInvite(ctx, {
        email: again.email,
        token: again.token,
        role: preview?.role ?? "technician",
      });
      return json({ id: again.id, email: again.email, ...sent }, ctx.requestId);
    },
  },
  "/v1/invites/:id": {
    DELETE: async (ctx, params) => {
      const { token, access } = await authenticateForCompany(ctx);
      requirePermission(access, "team.invite");
      const id = params["id"] ?? "";
      if (!isUuid(id)) throw new ApiError("invite_not_found");
      await ctx.deps.team.cancelInvite(token, id.toLowerCase());
      return new Response(null, { status: 204, headers: { "x-request-id": ctx.requestId } });
    },
  },
  // One person's access, for people who manage the team.
  "/v1/team/members/:id": {
    GET: async (ctx, params) => {
      const { token, access } = await authenticateForCompany(ctx);
      requirePermission(access, "team.manage");
      const member = await ctx.deps.team.memberAccess(token, memberId(params));
      if (!member) throw new ApiError("member_not_found");
      return json({ member }, ctx.requestId);
    },
    // Changes role, record scope and status, in that order. Each change is
    // checked by the database and safe to repeat.
    PATCH: async (ctx, params) => {
      const { token, access } = await authenticateForCompany(ctx);
      requirePermission(access, "team.manage");
      const id = memberId(params);
      const input = await parseBody(ctx, memberUpdateInput);
      if (input.role !== undefined) {
        await ctx.deps.team.changeMemberRole(token, id, input.role, input.customRoleId ?? null);
      }
      if (input.recordScope !== undefined) {
        await ctx.deps.team.setMemberScope(token, id, input.recordScope);
      }
      if (input.status !== undefined) {
        await ctx.deps.team.setMemberStatus(token, id, input.status);
      }
      const member = await ctx.deps.team.memberAccess(token, id);
      if (!member) throw new ApiError("member_not_found");
      return json({ member }, ctx.requestId);
    },
  },
  // Grant or deny one permission for one person ({ effect: null } clears it).
  "/v1/team/members/:id/overrides/:permission": {
    PUT: async (ctx, params) => {
      const { token, access } = await authenticateForCompany(ctx);
      requirePermission(access, "team.manage");
      const id = memberId(params);
      const permission = permissionKey.safeParse(params["permission"] ?? "");
      if (!permission.success) {
        throw new ApiError("invalid_input", { permission: "Unknown permission" });
      }
      const { effect } = await parseBody(ctx, memberOverrideInput);
      await ctx.deps.team.setMemberOverride(token, id, permission.data, effect);
      const member = await ctx.deps.team.memberAccess(token, id);
      if (!member) throw new ApiError("member_not_found");
      return json({ member }, ctx.requestId);
    },
  },
  // The company's own roles. Anyone who sees the team sees them; only
  // roles.manage makes, changes or deletes them.
  "/v1/roles": {
    GET: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "team.view");
      const roles = await ctx.deps.team.roles(token, membership.companyId);
      return json({ roles }, ctx.requestId);
    },
    POST: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "roles.manage");
      const key = idempotencyKey(ctx.request);
      const input = await parseBody(ctx, customRoleInput);
      const id = await ctx.deps.team.saveRole(token, membership.companyId, null, input, key);
      return json(
        { role: await findRole(ctx, token, membership.companyId, id) },
        ctx.requestId,
        201,
      );
    },
  },
  "/v1/roles/:id": {
    PUT: async (ctx, params) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "roles.manage");
      const id = roleId(params);
      const input = await parseBody(ctx, customRoleInput);
      await ctx.deps.team.saveRole(token, membership.companyId, id, input, null);
      return json({ role: await findRole(ctx, token, membership.companyId, id) }, ctx.requestId);
    },
    DELETE: async (ctx, params) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "roles.manage");
      await ctx.deps.team.deleteRole(token, membership.companyId, roleId(params));
      return new Response(null, { status: 204, headers: { "x-request-id": ctx.requestId } });
    },
  },
  // What an invite link is for. No sign-in: the token is the secret.
  "/v1/invites/preview": {
    POST: async (ctx) => {
      const { token } = await parseBody(ctx, inviteTokenInput);
      const preview = await ctx.deps.team.previewInvite(token);
      if (!preview) throw new ApiError("invite_not_found");
      return json({ invite: preview }, ctx.requestId);
    },
  },
  // Join the company. Only the account with the invited email can.
  "/v1/invites/accept": {
    POST: async (ctx) => {
      const { token } = await authenticate(ctx);
      const body = await parseBody(ctx, inviteTokenInput);
      const companyId = await ctx.deps.team.acceptInvite(token, body.token);
      return json({ companyId }, ctx.requestId);
    },
  },
  // CSV imports. The apps read and map the file; every row is checked again
  // here, and each row's record is made with its own retry-safe key.
  "/v1/imports": {
    GET: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "data.import");
      return json(
        { imports: await ctx.deps.imports.list(token, membership.companyId) },
        ctx.requestId,
      );
    },
    POST: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "data.import");
      const key = idempotencyKey(ctx.request);
      const input = await parseBody(ctx, importRequestInput);
      if (input.rows.length > MAX_IMPORT_ROWS[input.kind]) {
        throw new ApiError("invalid_input", {
          rows: `Import ${MAX_IMPORT_ROWS[input.kind]} rows or fewer at a time`,
        });
      }
      // Each kind also needs the permission to make its records.
      if (input.kind === "team_invites") requirePermission(access, "team.invite");
      const companyId = membership.companyId;
      const run = await ctx.deps.imports.start(
        token,
        companyId,
        { kind: input.kind, fileName: input.fileName, totalRows: input.rows.length },
        key,
      );
      // A retry of a finished run returns it as it was.
      if (run.existing && run.status === "completed") {
        return json({ import: withoutExisting(run) }, ctx.requestId);
      }
      const checked = checkInviteRows(input.rows, await ctx.deps.team.roles(token, companyId));
      const errors: ImportRowError[] = rowErrors(checked);
      let imported = 0;
      for (const row of checked) {
        if ("error" in row) continue;
        try {
          const made = await ctx.deps.team.createInvite(
            token,
            companyId,
            row.value,
            await rowRequestKey(key, row.line),
          );
          await sendInvite(ctx, {
            email: row.value.email,
            token: made.token,
            role: row.value.role,
          });
          imported += 1;
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          errors.push({
            line: row.line,
            message: IMPORT_ROW_MESSAGES[error.code] ?? "Couldn't invite",
          });
        }
      }
      errors.sort((a, b) => a.line - b.line);
      const done = await ctx.deps.imports.finish(token, run.id, {
        imported,
        failed: input.rows.length - imported,
        errors: errors.slice(0, 500),
      });
      return json({ import: done }, ctx.requestId, 201);
    },
  },
  "/v1/imports/:id": {
    GET: async (ctx, params) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      requirePermission(access, "data.import");
      const id = params["id"] ?? "";
      if (!isUuid(id)) throw new ApiError("import_not_found");
      const run = await ctx.deps.imports.get(token, membership.companyId, id.toLowerCase());
      if (!run) throw new ApiError("import_not_found");
      return json({ import: run }, ctx.requestId);
    },
  },
  // The caller's workspace (from their role) and their own interface mode.
  // Everyone in the company may read and set their own; nothing here grants
  // access, which stays with their permissions.
  "/v1/workspace": {
    GET: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      const mode = await ctx.deps.memberships.interfaceMode(token, membership.companyId);
      return json({ workspace: workspacePreferences(access, mode) }, ctx.requestId);
    },
    PUT: async (ctx) => {
      const { token, access, membership } = await authenticateForCompany(ctx);
      const { mode } = await parseBody(ctx, interfaceModeInput);
      await ctx.deps.memberships.setInterfaceMode(token, membership.companyId, mode);
      return json({ workspace: workspacePreferences(access, mode) }, ctx.requestId);
    },
  },
  // What the caller may do in the company named in X-Company-Id.
  "/v1/permissions": {
    GET: async (ctx) => {
      const { access } = await authenticateForCompany(ctx);
      return json({ access }, ctx.requestId);
    },
  },
};

function withoutExisting(run: ImportRun & { existing: boolean }): ImportRun {
  const copy: ImportRun & { existing?: boolean } = { ...run };
  delete copy.existing;
  return copy;
}

/** Why one row of an import wasn't imported, in words for the person. */
const IMPORT_ROW_MESSAGES: Partial<Record<string, string>> = {
  already_on_team: "Already on the team",
  already_invited: "Already has an open invite",
  seat_limit_reached: "No seats left on the plan",
  not_allowed: "You can't give that role",
  invalid_input: "That role can't be used here",
};

function workspacePreferences(
  access: EffectivePermissions,
  chosen: WorkspacePreferences["mode"] | null,
): WorkspacePreferences {
  // A custom role keeps the built-in role it was made from, so access.role
  // decides the workspace for everyone.
  const defaultMode = defaultInterfaceMode(access.role);
  return {
    workspace: workspaceForRole(access.role),
    mode: chosen ?? defaultMode,
    defaultMode,
    chosen: chosen !== null,
  };
}

/** Exact paths first, then patterns with one :param segment. */
function isOnboardingStep(value: string): value is OnboardingStep {
  return (ONBOARDING_STEPS as readonly string[]).includes(value);
}

async function loadOnboarding(ctx: Context, token: string, companyId: string) {
  const onboarding = await ctx.deps.companies.onboarding(token, companyId);
  if (!onboarding) throw new ApiError("not_allowed");
  return onboarding;
}

function roleId(params: Record<string, string>): string {
  const id = params["id"] ?? "";
  if (!isUuid(id)) throw new ApiError("role_not_found");
  return id.toLowerCase();
}

async function findRole(ctx: Context, token: string, companyId: string, id: string) {
  const role = (await ctx.deps.team.roles(token, companyId)).find((r) => r.id === id);
  if (!role) throw new ApiError("role_not_found");
  return role;
}

function memberId(params: Record<string, string>): string {
  const id = params["id"] ?? "";
  if (!isUuid(id)) throw new ApiError("member_not_found");
  return id.toLowerCase();
}

function matchRoute(path: string): {
  route: Partial<Record<string, Handler>> | undefined;
  params: Record<string, string>;
} {
  if (routes[path]) return { route: routes[path], params: {} };
  const parts = path.split("/");
  for (const [pattern, route] of Object.entries(routes)) {
    const want = pattern.split("/");
    if (want.length !== parts.length || !pattern.includes(":")) continue;
    const params: Record<string, string> = {};
    const matches = want.every((seg, i) => {
      if (seg.startsWith(":")) {
        params[seg.slice(1)] = parts[i] ?? "";
        return (parts[i] ?? "") !== "";
      }
      return seg === parts[i];
    });
    if (matches) return { route, params };
  }
  return { route: undefined, params: {} };
}

export async function handleRequest(request: Request, deps: Deps): Promise<Response> {
  const requestId = deps.newRequestId?.() ?? crypto.randomUUID();
  const origin = request.headers.get("origin");

  if (request.method === "OPTIONS") return preflight(origin, deps.allowedOrigins);

  const path = new URL(request.url).pathname;
  const { route, params } = matchRoute(path);
  let response: Response;
  if (!route) {
    response = errorResponse("not_found", requestId);
  } else {
    const handler = route[request.method];
    if (!handler) {
      response = errorResponse("method_not_allowed", requestId);
    } else {
      try {
        response = await handler({ request, requestId, deps }, params);
      } catch (error) {
        if (error instanceof ApiError) {
          response = errorResponse(error.code, requestId, error.fields);
        } else {
          // Log the id and error type only: never tokens or request bodies.
          console.error(
            JSON.stringify({ requestId, error: error instanceof Error ? error.name : "unknown" }),
          );
          response = errorResponse("internal_error", requestId);
        }
      }
    }
  }
  return withCors(response, origin, deps.allowedOrigins);
}

let cached: { key: string; deps: Deps } | undefined;

/** Builds dependencies once per Worker isolate; the key set is cached by jose. */
export function depsFromEnv(env: Env): Deps {
  const key = [
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    env.ALLOWED_ORIGINS,
    env.APP_URL,
    env.MAIL_API_URL,
  ].join("|");
  if (cached?.key === key) return cached.deps;
  const base = env.SUPABASE_URL.replace(/\/$/, "");
  const deps: Deps = {
    verifier: {
      keys: createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`)),
      issuer: `${base}/auth/v1`,
      audience: "authenticated",
    },
    memberships: supabaseMembershipStore({
      url: base,
      publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
    }),
    companies: supabaseCompanyStore({ url: base, publishableKey: env.SUPABASE_PUBLISHABLE_KEY }),
    sessions: supabaseSessionStore({ url: base, publishableKey: env.SUPABASE_PUBLISHABLE_KEY }),
    team: supabaseTeamStore({ url: base, publishableKey: env.SUPABASE_PUBLISHABLE_KEY }),
    imports: supabaseImportStore({ url: base, publishableKey: env.SUPABASE_PUBLISHABLE_KEY }),
    mailer: env.MAIL_API_URL
      ? mailpitMailer({ url: env.MAIL_API_URL, from: env.MAIL_FROM ?? "team@tradefast.test" })
      : noMailer,
    appUrl: (env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
    allowedOrigins: (env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
  };
  cached = { key, deps };
  return deps;
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> =>
    handleRequest(request, depsFromEnv(env)),
};
