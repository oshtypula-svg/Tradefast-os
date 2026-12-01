import {
  isPermission,
  resolvePermissions,
  type CustomRoleSummary,
  type Permission,
  type PermissionOverride,
} from "@tradefast/permissions";
import { SignJWT, createLocalJWKSet, decodeJwt, exportJWK, generateKeyPair } from "jose";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Principal } from "./auth";
import { COMPANY_ROLES } from "@tradefast/types";
import type {
  BusinessSettings,
  CompanyProfile,
  CompanyRole,
  ImportRun,
  InterfaceMode,
  OnboardingStatus,
  OnboardingStep,
  WorkspacePreferences,
} from "@tradefast/types";
import type { MailMessage } from "./mail";
import { inviteEmail } from "./mail";
import type { TeamStore } from "./team";
import { rowRequestKey, type ImportStore } from "./imports";
import { supabaseCompanyStore, type CompanyStore } from "./companies";
import { ApiError } from "./http";
import { handleRequest, type Deps } from "./index";
import { supabaseMembershipStore, type Membership } from "./tenancy";

const ISSUER = "http://127.0.0.1:54321/auth/v1";
const AVERY = "a0000000-0000-4000-8000-00000000000a";
const NORTH = "11111111-1111-4111-8111-111111111111";
const SOUTH = "22222222-2222-4222-8222-222222222222";

let signingKey: CryptoKey;
let otherKey: CryptoKey;
let deps: Deps;

const BLAIR = "b0000000-0000-4000-8000-00000000000b";
const KEY = "33333333-3333-4333-8333-333333333333";

const CASEY = "c0000000-0000-4000-8000-00000000000c";

const interfaceModes = new Map<string, InterfaceMode>();
const importRuns = new Map<string, ImportRun & { key: string }>();
const fakeImports: ImportStore = {
  start: async (_t, _c, input, key) => {
    for (const run of importRuns.values()) {
      if (run.key === key) return { ...run, existing: true };
    }
    const run = {
      id: crypto.randomUUID(),
      kind: input.kind,
      fileName: input.fileName,
      status: "running" as const,
      totalRows: input.totalRows,
      importedRows: 0,
      failedRows: 0,
      createdAt: "2026-12-01T00:00:00Z",
      createdByName: "Avery",
      errors: [],
      key,
    };
    importRuns.set(run.id, run);
    return { ...run, existing: false };
  },
  finish: async (_t, id, result) => {
    const run = importRuns.get(id);
    if (!run || run.status !== "running") throw new ApiError("import_not_found");
    Object.assign(run, {
      status: "completed",
      importedRows: result.imported,
      failedRows: result.failed,
      errors: result.errors,
    });
    return run;
  },
  list: async () => [...importRuns.values()].map(({ errors: _e, ...r }) => r),
  get: async (_t, _c, id) => importRuns.get(id) ?? null,
};
const subOf = (t: string): string =>
  (JSON.parse(atob(t.split(".")[1] ?? "")) as { sub: string }).sub;

const memberships: Record<string, Membership[]> = {
  [AVERY]: [{ companyId: NORTH, companyName: "North Air", role: "owner" }],
  [BLAIR]: [{ companyId: NORTH, companyName: "North Air", role: "technician" }],
  [CASEY]: [{ companyId: NORTH, companyName: "North Air", role: "general_manager" }],
};

/** Per-person overrides, as the database would hold them. */
const overrides: Record<string, PermissionOverride[]> = {
  [CASEY]: [{ permission: "company.edit", effect: "deny" }],
};

/** Stand-in for public.my_permissions: the same rules, from the shared package. */
async function fakePermissions(token: string, companyId: string) {
  const claims = decodeJwt(token);
  const userId = claims.sub ?? "";
  const m = (memberships[userId] ?? []).find((x) => x.companyId === companyId);
  if (!m) return null;
  return resolvePermissions({
    role: m.role,
    overrides: overrides[userId] ?? [],
    aal: claims["aal"] === "aal2" ? "aal2" : "aal1",
  });
}

const profile = (id: string, name: string): CompanyProfile => ({
  id,
  name,
  legalName: null,
  timeZone: "America/Chicago",
  categories: ["commercial"],
  addressLine1: null,
  addressLine2: null,
  city: null,
  region: null,
  postalCode: null,
  countryCode: "US",
});

/** Tokens whose session was signed out, and the devices each person has. */
const revokedTokens = new Set<string>();
const fakeSessions = {
  isActive: async (t: string) => !revokedTokens.has(t),
  list: async () => [
    {
      id: KEY,
      createdAt: "2026-12-01T00:00:00Z",
      lastActiveAt: "2026-12-01T01:00:00Z",
      userAgent: "test",
      ip: "127.0.0.1",
      aal: "aal1" as const,
      current: true,
    },
  ],
  revoke: async (_t: string, id: string) => id === KEY,
  recoveryCodesLeft: async () => 7,
  createRecoveryCodes: async () => ["ABCDE-FGHJK", "MNPQR-STUVW"],
  useRecoveryCode: async (_t: string, code: string) => {
    if (code === "LOCKEDLOCK") throw new ApiError("rate_limited");
    return code === "ABCDEFGHJK";
  },
};

/** Mail the API sent, newest last. */
const sentMail: MailMessage[] = [];

/** The one person the fake team store knows, and the changes made to them. */
const MEMBER = "d0000000-0000-4000-8000-00000000000d";
const memberChanges: [string, string][] = [];
const memberRole = (): CompanyRole =>
  (memberChanges.findLast((c) => c[0] === "role")?.[1] as CompanyRole | undefined) ?? "technician";

/** In-memory custom roles, and the request key each was made with. */
const customRoles = new Map<string, CustomRoleSummary>();
const roleKeys = new Map<string, string>();

/** In-memory invites, enough to check the API's own rules. */
const TOKEN = "t".repeat(43);
const invites = new Map<string, { email: string; role: CompanyRole; key: string }>();
const fakeTeam: TeamStore = {
  members: async () => [],
  invites: async () =>
    [...invites.entries()].map(([id, i]) => ({
      id,
      email: i.email,
      role: i.role,
      customRoleId: null,
      status: "pending" as const,
      expiresAt: "2026-12-08T00:00:00Z",
      sentCount: 1,
      lastSentAt: "2026-12-01T00:00:00Z",
      createdAt: "2026-12-01T00:00:00Z",
    })),
  seats: async () => ({ plan: "trial", limit: 5, used: 1 + invites.size, trialEndsAt: null }),
  createInvite: async (_t, _c, input, key) => {
    for (const [id, i] of invites) if (i.key === key) return { id, token: TOKEN };
    if ([...invites.values()].some((i) => i.email === input.email))
      throw new ApiError("already_invited");
    const id = crypto.randomUUID();
    invites.set(id, { email: input.email, role: input.role, key });
    return { id, token: TOKEN };
  },
  resendInvite: async (_t, id) => {
    const i = invites.get(id);
    if (!i) throw new ApiError("invite_not_found");
    return { id, token: TOKEN, email: i.email };
  },
  cancelInvite: async (_t, id) => {
    if (!invites.delete(id)) throw new ApiError("invite_not_found");
  },
  previewInvite: async (token) =>
    token === TOKEN
      ? {
          companyName: "North Air <script>",
          role: "technician",
          customRoleName: null,
          email: "teo@example.test",
          invitedBy: "Avery",
          state: "open",
          expiresAt: "2026-12-08T00:00:00Z",
        }
      : null,
  acceptInvite: async (_t, token) => {
    if (token !== TOKEN) throw new ApiError("invite_not_found");
    return NORTH;
  },
  memberAccess: async (_t, id) =>
    id === MEMBER
      ? {
          membershipId: MEMBER,
          role: memberRole(),
          customRoleId: null,
          customRoleName: null,
          status: "active",
          recordScope: null,
          roleRecordScope: "all",
          overrides: [],
          permissions: ["jobs.view"],
        }
      : null,
  changeMemberRole: async (_t, id, role) => {
    if (id !== MEMBER) throw new ApiError("member_not_found");
    memberChanges.push(["role", role]);
  },
  setMemberStatus: async (_t, id, status) => {
    if (id !== MEMBER) throw new ApiError("member_not_found");
    memberChanges.push(["status", status]);
  },
  setMemberScope: async (_t, id, scope) => {
    if (id !== MEMBER) throw new ApiError("member_not_found");
    memberChanges.push(["scope", String(scope)]);
  },
  setMemberOverride: async (_t, id, permission, effect) => {
    if (id !== MEMBER) throw new ApiError("member_not_found");
    memberChanges.push(["override", `${permission}=${String(effect)}`]);
  },
  roles: async () => [...customRoles.values()],
  saveRole: async (_t, _c, roleId, input, key) => {
    if (roleId === null && key) {
      for (const r of customRoles.values()) if (roleKeys.get(r.id) === key) return r.id;
    }
    if ([...customRoles.values()].some((r) => r.name === input.name && r.id !== roleId))
      throw new ApiError("role_name_taken");
    const id = roleId ?? crypto.randomUUID();
    if (roleId && !customRoles.has(roleId)) throw new ApiError("role_not_found");
    customRoles.set(id, {
      id,
      ...input,
      permissions: input.permissions.filter(isPermission),
      memberCount: 0,
    });
    if (key) roleKeys.set(id, key);
    return id;
  },
  deleteRole: async (_t, _c, id) => {
    if (!customRoles.delete(id)) throw new ApiError("role_not_found");
  },
};

/** In-memory stand-in for the database. Same key, same company. */
function fakeCompanies(): CompanyStore & {
  byKey: Map<string, string>;
  rows: Map<string, CompanyProfile>;
} {
  const rows = new Map<string, CompanyProfile>([[NORTH, profile(NORTH, "North Air")]]);
  const steps = new Map<string, Partial<Record<OnboardingStep, OnboardingStatus>>>();
  const byKey = new Map<string, string>();
  const business = new Map<string, BusinessSettings>();
  const defaults: BusinessSettings = {
    hours: null,
    tax: { label: "Sales tax", defaultRateBp: null, registration: null, pricesIncludeTax: false },
    formats: { currency: "USD", dateFormat: "mdy", weekStartsOn: 0 },
  };
  return {
    rows,
    byKey,
    async businessSettings(_t, id) {
      return rows.has(id) ? (business.get(id) ?? defaults) : null;
    },
    async saveBusinessSettings(_t, id, input) {
      if (!rows.has(id)) return false;
      business.set(id, input as BusinessSettings);
      return true;
    },
    async create(token, input, key) {
      const existing = byKey.get(key);
      if (existing) return existing;
      const id = crypto.randomUUID();
      // Like create_company: the caller becomes the owner.
      const sub = decodeJwt(token).sub ?? "";
      memberships[sub] = [
        ...(memberships[sub] ?? []),
        { companyId: id, companyName: input.name, role: "owner" },
      ];
      rows.set(id, {
        ...profile(id, input.name),
        timeZone: input.timeZone,
        categories: input.categories,
      });
      byKey.set(key, id);
      return id;
    },
    async get(_token, id) {
      return rows.get(id) ?? null;
    },
    async update(_token, id, input) {
      const row = rows.get(id);
      if (!row) return null;
      const next = { ...row, name: input.name, city: input.city ?? null };
      rows.set(id, next);
      return next;
    },
    async onboarding(_token, id) {
      const row = rows.get(id);
      if (!row) return null;
      return {
        steps: { company: "done" as const, ...(steps.get(id) ?? {}) },
        services: { categories: row.categories, serviceRadiusMiles: null, servicePostalCodes: [] },
        settings: { phone: null, contactEmail: null, website: null, units: "imperial" as const },
      };
    },
    async saveServices(_token, id) {
      return rows.has(id);
    },
    async saveSettings(_token, id) {
      return rows.has(id);
    },
    async setOnboardingStep(_token, id, step, status) {
      const mine = { ...(steps.get(id) ?? {}) };
      if (status) mine[step] = status;
      else delete mine[step];
      steps.set(id, mine);
    },
  };
}

beforeAll(async () => {
  const pair = await generateKeyPair("ES256", { extractable: true });
  const other = await generateKeyPair("ES256");
  signingKey = pair.privateKey;
  otherKey = other.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "test-key", alg: "ES256" };
  deps = {
    verifier: {
      keys: createLocalJWKSet({ keys: [jwk] }),
      issuer: ISSUER,
      audience: "authenticated",
    },
    memberships: {
      listMemberships: async (principal: Principal) => memberships[principal.userId] ?? [],
      permissions: fakePermissions,
      interfaceMode: async (t: string, companyId: string) =>
        interfaceModes.get(`${subOf(t)}|${companyId}`) ?? null,
      setInterfaceMode: async (t: string, companyId: string, mode: InterfaceMode | null) => {
        if (mode === null) interfaceModes.delete(`${subOf(t)}|${companyId}`);
        else interfaceModes.set(`${subOf(t)}|${companyId}`, mode);
      },
    },
    companies: fakeCompanies(),
    sessions: fakeSessions,
    team: fakeTeam,
    imports: fakeImports,
    mailer: { send: async (m) => (sentMail.push(m), true) },
    appUrl: "http://localhost:3000",
    allowedOrigins: ["http://localhost:3000"],
    newRequestId: () => "req-1",
  };
});

async function token(
  overrides: {
    sub?: string;
    iss?: string;
    aud?: string;
    exp?: number;
    role?: string;
    key?: CryptoKey;
    aal?: "aal1" | "aal2";
  } = {},
): Promise<string> {
  return new SignJWT({
    role: overrides.role ?? "authenticated",
    email: "avery@example.test",
    aal: overrides.aal ?? "aal1",
  })
    .setProtectedHeader({ alg: "ES256", kid: "test-key" })
    .setSubject(overrides.sub ?? AVERY)
    .setIssuer(overrides.iss ?? ISSUER)
    .setAudience(overrides.aud ?? "authenticated")
    .setIssuedAt()
    .setExpirationTime(overrides.exp ?? Math.floor(Date.now() / 1000) + 600)
    .sign(overrides.key ?? signingKey);
}

function get(path: string, headers: Record<string, string> = {}): Promise<Response> {
  return handleRequest(new Request(`http://localhost${path}`, { headers }), deps);
}

describe("public routes", () => {
  it("answers the health check without a token", async () => {
    const res = await get("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", service: "tradefast-api" });
  });

  it("returns 404 for unknown routes", async () => {
    expect((await get("/customers")).status).toBe(404);
  });

  it("returns 405 for the wrong method", async () => {
    const res = await handleRequest(
      new Request("http://localhost/v1/me", { method: "DELETE" }),
      deps,
    );
    expect(res.status).toBe(405);
  });
});

describe("sign-in checks", () => {
  it("rejects a request with no token", async () => {
    const res = await get("/v1/me");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthenticated", requestId: "req-1" });
    expect(res.headers.get("www-authenticate")).toContain("Bearer");
  });

  it("rejects a header that is not a bearer token", async () => {
    expect((await get("/v1/me", { authorization: "Basic abc" })).status).toBe(401);
  });

  it("rejects a token signed with another key", async () => {
    const res = await get("/v1/me", { authorization: `Bearer ${await token({ key: otherKey })}` });
    expect(await res.json()).toMatchObject({ error: "invalid_token" });
  });

  it("rejects a tampered token", async () => {
    const [h, , s] = (await token()).split(".");
    const forged = Buffer.from(JSON.stringify({ sub: AVERY, role: "authenticated" })).toString(
      "base64url",
    );
    const res = await get("/v1/me", { authorization: `Bearer ${h}.${forged}.${s}` });
    expect(await res.json()).toMatchObject({ error: "invalid_token" });
  });

  it("rejects an expired token", async () => {
    const res = await get("/v1/me", {
      authorization: `Bearer ${await token({ exp: Math.floor(Date.now() / 1000) - 60 })}`,
    });
    expect(await res.json()).toMatchObject({ error: "token_expired" });
  });

  it("rejects the wrong issuer, audience or role", async () => {
    for (const bad of [
      { iss: "https://evil.example/auth/v1" },
      { aud: "anon" },
      { role: "service_role" },
    ]) {
      const res = await get("/v1/me", { authorization: `Bearer ${await token(bad)}` });
      expect(res.status).toBe(401);
    }
  });

  it("rejects an unsigned token", async () => {
    const header = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({ sub: AVERY, iss: ISSUER, aud: "authenticated" }),
    ).toString("base64url");
    expect((await get("/v1/me", { authorization: `Bearer ${header}.${body}.x` })).status).toBe(401);
  });

  it("returns the signed-in person and their companies", async () => {
    const res = await get("/v1/me", { authorization: `Bearer ${await token()}` });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      user: { id: AVERY, email: "avery@example.test", aal: "aal1" },
      memberships: [{ companyId: NORTH, companyName: "North Air", role: "owner" }],
    });
  });
});

describe("company checks", () => {
  it("needs a company id", async () => {
    const res = await get("/v1/company", { authorization: `Bearer ${await token()}` });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "company_required" });
  });

  it("rejects a malformed company id", async () => {
    const res = await get("/v1/company", {
      authorization: `Bearer ${await token()}`,
      "x-company-id": "north' or 1=1",
    });
    expect(await res.json()).toMatchObject({ error: "invalid_company_id" });
  });

  it("refuses a company the person does not belong to, without revealing it exists", async () => {
    const res = await get("/v1/company", {
      authorization: `Bearer ${await token()}`,
      "x-company-id": SOUTH,
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "not_a_member" });
  });

  it("checks the token before the company: no token means 401, not 404", async () => {
    expect((await get("/v1/company", { "x-company-id": NORTH })).status).toBe(401);
  });

  it("returns the company for a member", async () => {
    const res = await get("/v1/company", {
      authorization: `Bearer ${await token({ aal: "aal2" })}`,
      "x-company-id": NORTH.toUpperCase(),
    });
    expect(await res.json()).toMatchObject({ company: profile(NORTH, "North Air"), role: "owner" });
  });
});

function send(
  method: string,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> {
  return handleRequest(
    new Request(`http://localhost${path}`, {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    deps,
  );
}

const newCompany = {
  name: " Delta Comfort ",
  timeZone: "America/Denver",
  categories: ["installation"],
};

describe("creating a company", () => {
  it("needs a signed-in person", async () => {
    expect(
      (await send("POST", "/v1/companies", newCompany, { "idempotency-key": KEY })).status,
    ).toBe(401);
  });

  it("needs an idempotency key", async () => {
    const res = await send("POST", "/v1/companies", newCompany, {
      authorization: `Bearer ${await token()}`,
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "idempotency_key_required" });
  });

  it("returns one message per bad field", async () => {
    const res = await send(
      "POST",
      "/v1/companies",
      { name: "", timeZone: "Mars/Olympus", categories: [] },
      { authorization: `Bearer ${await token()}`, "idempotency-key": KEY },
    );
    expect(res.status).toBe(422);
    const body = (await res.json()) as { fields: Record<string, string> };
    expect(Object.keys(body.fields).sort()).toEqual(["categories", "name", "timeZone"]);
  });

  it("refuses a body that is not JSON", async () => {
    const res = await send("POST", "/v1/companies", "{not json", {
      authorization: `Bearer ${await token()}`,
      "idempotency-key": KEY,
    });
    expect(res.status).toBe(422);
  });

  it("refuses a body over 16 KB", async () => {
    const res = await send(
      "POST",
      "/v1/companies",
      { ...newCompany, padding: "x".repeat(17_000) },
      { authorization: `Bearer ${await token()}`, "idempotency-key": KEY },
    );
    expect(res.status).toBe(422);
  });

  it("creates the company with the caller as owner, and a retry returns the same one", async () => {
    const headers = { authorization: `Bearer ${await token()}`, "idempotency-key": KEY };
    const first = await send("POST", "/v1/companies", newCompany, headers);
    expect(first.status).toBe(201);
    const made = (await first.json()) as { company: CompanyProfile; role: string };
    expect(made.role).toBe("owner");
    expect(made.company.name).toBe("Delta Comfort");
    const again = (await (await send("POST", "/v1/companies", newCompany, headers)).json()) as {
      company: CompanyProfile;
    };
    expect(again.company.id).toBe(made.company.id);
  });
});

describe("editing the company profile", () => {
  const edit = {
    name: "North Air & Heat",
    timeZone: "America/Chicago",
    categories: ["commercial"],
    countryCode: "US",
    city: "Duluth",
  };

  it("lets an owner edit", async () => {
    const res = await send("PATCH", "/v1/company", edit, {
      authorization: `Bearer ${await token({ aal: "aal2" })}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      company: { name: "North Air & Heat", city: "Duluth" },
    });
  });

  it("refuses a technician before touching the database", async () => {
    const res = await send("PATCH", "/v1/company", edit, {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "not_allowed" });
  });

  it("refuses a general manager whose company.edit was taken away", async () => {
    const res = await send("PATCH", "/v1/company", edit, {
      authorization: `Bearer ${await token({ sub: CASEY })}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "not_allowed" });
  });

  it("refuses a company the person does not belong to", async () => {
    const res = await send("PATCH", "/v1/company", edit, {
      authorization: `Bearer ${await token()}`,
      "x-company-id": SOUTH,
    });
    expect(res.status).toBe(404);
  });
});

describe("permissions", () => {
  it("returns what the person may do", async () => {
    const res = await get("/v1/permissions", {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(200);
    const { access } = (await res.json()) as {
      access: { permissions: string[]; recordScope: string };
    };
    expect(access.permissions).toContain("jobs.edit");
    expect(access.permissions).not.toContain("money.costs");
    expect(access.recordScope).toBe("assigned");
  });

  it("is sent with the company", async () => {
    const res = await get("/v1/company", {
      authorization: `Bearer ${await token({ aal: "aal2" })}`,
      "x-company-id": NORTH,
    });
    expect(await res.json()).toMatchObject({ access: { role: "owner", twoStepSatisfied: true } });
  });

  it("needs a company the person belongs to", async () => {
    const res = await get("/v1/permissions", {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": SOUTH,
    });
    expect(res.status).toBe(404);
  });
});

describe("team and invites", () => {
  const owner = async () => ({
    authorization: `Bearer ${await token({ aal: "aal2" })}`,
    "x-company-id": NORTH,
  });

  it("shows the team to people with team.view", async () => {
    const res = await get("/v1/team", await owner());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ seats: { limit: 5 } });
  });

  it("hides the team from a technician", async () => {
    const res = await get("/v1/team", {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(403);
  });

  it("invites by email, sends the link and returns it", async () => {
    const res = await send(
      "POST",
      "/v1/invites",
      { email: " Teo@Example.test ", role: "technician" },
      { ...(await owner()), "idempotency-key": KEY },
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { link: string; emailSent: boolean; email: string };
    expect(body).toMatchObject({ email: "teo@example.test", emailSent: true });
    expect(body.link).toBe(`http://localhost:3000/invite/${TOKEN}`);
    const mail = sentMail.at(-1);
    expect(mail?.to).toBe("teo@example.test");
    expect(mail?.text).toContain(body.link);
  });

  it("needs an idempotency key and a valid email", async () => {
    expect(
      (
        await send(
          "POST",
          "/v1/invites",
          { email: "x@example.test", role: "technician" },
          await owner(),
        )
      ).status,
    ).toBe(400);
    const res = await send(
      "POST",
      "/v1/invites",
      { email: "nope", role: "boss" },
      { ...(await owner()), "idempotency-key": crypto.randomUUID() },
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({
      fields: { email: expect.any(String), role: expect.any(String) },
    });
  });

  it("refuses people without team.invite", async () => {
    const res = await send(
      "POST",
      "/v1/invites",
      { email: "z@example.test", role: "technician" },
      {
        authorization: `Bearer ${await token({ sub: BLAIR })}`,
        "x-company-id": NORTH,
        "idempotency-key": crypto.randomUUID(),
      },
    );
    expect(res.status).toBe(403);
  });

  it("reports a second invite to the same email", async () => {
    const res = await send(
      "POST",
      "/v1/invites",
      { email: "teo@example.test", role: "technician" },
      { ...(await owner()), "idempotency-key": crypto.randomUUID() },
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "already_invited" });
  });

  it("previews a link without signing in", async () => {
    const res = await send("POST", "/v1/invites/preview", { token: TOKEN });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ invite: { companyName: "North Air <script>" } });
    expect((await send("POST", "/v1/invites/preview", { token: "u".repeat(43) })).status).toBe(404);
    expect((await send("POST", "/v1/invites/preview", { token: "short" })).status).toBe(422);
  });

  it("accepts only when signed in", async () => {
    expect((await send("POST", "/v1/invites/accept", { token: TOKEN })).status).toBe(401);
    const res = await send(
      "POST",
      "/v1/invites/accept",
      { token: TOKEN },
      { authorization: `Bearer ${await token({ sub: BLAIR })}` },
    );
    expect(await res.json()).toEqual({ companyId: NORTH });
  });

  it("resends and cancels", async () => {
    const [id] = [...invites.keys()];
    const again = await send("POST", `/v1/invites/${id}/resend`, {}, await owner());
    expect(again.status).toBe(200);
    expect((await send("DELETE", `/v1/invites/${id}`, undefined, await owner())).status).toBe(204);
    expect((await send("DELETE", `/v1/invites/${id}`, undefined, await owner())).status).toBe(404);
  });

  it("escapes names in the email", () => {
    const mail = inviteEmail({
      to: "a@example.test",
      companyName: "<b>Bad</b>",
      roleLabel: "technician",
      invitedBy: null,
      link: "http://localhost:3000/invite/x",
    });
    expect(mail.html).not.toContain("<b>Bad</b>");
    expect(mail.html).toContain("&lt;b&gt;Bad&lt;/b&gt;");
  });
});

describe("Supabase company store", () => {
  it("calls create_company as the user with the request key", async () => {
    const fetchMock = vi.fn(async () => Response.json(NORTH));
    const store = supabaseCompanyStore({
      url: "http://db",
      publishableKey: "pk",
      fetch: fetchMock,
    });
    const id = await store.create(
      "user-token",
      { name: "North Air", timeZone: "UTC", categories: ["commercial"], countryCode: "US" },
      KEY,
    );
    expect(id).toBe(NORTH);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://db/rest/v1/rpc/create_company");
    expect(JSON.parse(init.body as string)).toMatchObject({
      company_request_key: KEY,
      company_country_code: "US",
    });
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer user-token");
  });

  it("treats an update that changed no rows as not allowed", async () => {
    const store = supabaseCompanyStore({
      url: "http://db",
      publishableKey: "pk",
      fetch: async () => Response.json([]),
    });
    const input = {
      name: "N",
      timeZone: "UTC",
      categories: ["commercial" as const],
      countryCode: "US",
    };
    expect(await store.update("t", NORTH, input)).toBeNull();
  });
});

describe("signed-out devices and two-step sign-in", () => {
  it("refuses a valid token whose session was signed out", async () => {
    const t = await token();
    revokedTokens.add(t);
    const res = await get("/v1/me", { authorization: `Bearer ${t}` });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "session_revoked" });
  });

  it("asks an owner to pass two-step sign-in before company routes", async () => {
    const res = await get("/v1/company", {
      authorization: `Bearer ${await token()}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "mfa_required" });
  });

  it("does not ask a technician for two-step sign-in", async () => {
    const res = await get("/v1/company", {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(200);
  });

  it("still lists companies at aal1, so the app can send owners to two-step setup", async () => {
    const res = await get("/v1/me", { authorization: `Bearer ${await token()}` });
    expect(res.status).toBe(200);
  });

  it("lists the person's devices", async () => {
    const res = await get("/v1/sessions", { authorization: `Bearer ${await token()}` });
    expect(await res.json()).toMatchObject({ sessions: [{ id: KEY, current: true }] });
  });

  it("signs a device out, and 404s for one that is not theirs or not a UUID", async () => {
    const auth = { authorization: `Bearer ${await token()}` };
    const del = (id: string) =>
      handleRequest(
        new Request(`http://localhost/v1/sessions/${id}`, { method: "DELETE", headers: auth }),
        deps,
      );
    expect((await del(KEY)).status).toBe(204);
    expect((await del(NORTH)).status).toBe(404);
    expect((await del("not-a-uuid")).status).toBe(404);
    expect((await del("")).status).toBe(404);
  });
});

describe("recovery codes", () => {
  const post = async (path: string, body: unknown, aal: "aal1" | "aal2" = "aal1") =>
    handleRequest(
      new Request(`http://localhost${path}`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${await token({ aal })}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      }),
      deps,
    );

  it("says how many codes are left", async () => {
    const res = await get("/v1/recovery-codes", { authorization: `Bearer ${await token()}` });
    expect(await res.json()).toEqual({ left: 7 });
  });

  it("makes new codes only after two-step sign-in", async () => {
    expect((await post("/v1/recovery-codes", {})).status).toBe(403);
    const res = await post("/v1/recovery-codes", {}, "aal2");
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ codes: ["ABCDE-FGHJK", "MNPQR-STUVW"] });
  });

  it("uses a code in any case and with the dash", async () => {
    expect((await post("/v1/recovery-codes/use", { code: "abcde-fghjk" })).status).toBe(204);
  });

  it("refuses a wrong, badly formed or rate-limited code", async () => {
    const wrong = await post("/v1/recovery-codes/use", { code: "ZZZZZ-ZZZZZ" });
    expect(wrong.status).toBe(422);
    expect(await wrong.json()).toMatchObject({ fields: { code: expect.any(String) } });
    expect((await post("/v1/recovery-codes/use", { code: "123" })).status).toBe(422);
    expect((await post("/v1/recovery-codes/use", { code: "LOCKE-DLOCK" })).status).toBe(429);
  });
});

describe("browser access", () => {
  it("allows listed web origins", async () => {
    const res = await get("/health", { origin: "http://localhost:3000" });
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
  });

  it("ignores other origins", async () => {
    const res = await get("/health", { origin: "https://evil.example" });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const pre = await handleRequest(
      new Request("http://localhost/v1/me", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example" },
      }),
      deps,
    );
    expect(pre.status).toBe(403);
  });

  it("allows every method the API uses in preflight", async () => {
    const pre = await handleRequest(
      new Request("http://localhost/v1/company/settings", {
        method: "OPTIONS",
        headers: { origin: "http://localhost:3000", "access-control-request-method": "PUT" },
      }),
      deps,
    );
    const allowed = pre.headers.get("access-control-allow-methods") ?? "";
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
      expect(allowed).toContain(method);
    }
  });
});

describe("Supabase membership store", () => {
  it("asks the Data API as the user and maps rows", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json([{ company_id: NORTH, role: "owner", companies: { name: "North Air" } }]),
    );
    const store = supabaseMembershipStore({
      url: "http://db",
      publishableKey: "pk",
      fetch: fetchMock,
    });
    const principal: Principal = { userId: AVERY, email: null, sessionId: null, aal: "aal1" };
    expect(await store.listMemberships(principal, "user-token")).toEqual([
      { companyId: NORTH, companyName: "North Air", role: "owner" },
    ]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain(`user_id=eq.${AVERY}`);
    expect(url).toContain("status=eq.active");
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer user-token");
  });

  it("reports the database being down as a 503", async () => {
    const store = supabaseMembershipStore({
      url: "http://db",
      publishableKey: "pk",
      fetch: async () => {
        throw new Error("connection refused");
      },
    });
    const principal: Principal = { userId: AVERY, email: null, sessionId: null, aal: "aal1" };
    await expect(store.listMemberships(principal, "t")).rejects.toMatchObject({
      code: "upstream_unavailable",
    });
  });

  it("asks the database for permissions and drops unknown ones", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        role: "technician",
        customRoleId: null,
        customRoleName: null,
        permissions: ["jobs.view", "future.thing"],
        recordScope: "assigned",
        limits: { spendMinor: 0, refundMinor: 0, discountBp: 0 },
        twoStepSatisfied: true,
      }),
    );
    const store = supabaseMembershipStore({
      url: "http://db",
      publishableKey: "pk",
      fetch: fetchMock,
    });
    expect((await store.permissions("t", NORTH))?.permissions).toEqual(["jobs.view"]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://db/rest/v1/rpc/my_permissions");
    expect(JSON.parse(init.body as string)).toEqual({ target_company: NORTH });
  });

  it("returns null when the person is not a member", async () => {
    const store = supabaseMembershipStore({
      url: "http://db",
      publishableKey: "pk",
      fetch: async () => Response.json(null),
    });
    expect(await store.permissions("t", NORTH)).toBeNull();
  });
});

describe("managing the team", () => {
  const gm = async () => ({
    authorization: `Bearer ${await token({ sub: CASEY })}`,
    "x-company-id": NORTH,
    "content-type": "application/json",
  });
  const call = async (
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) =>
    handleRequest(
      new Request(`http://localhost${path}`, {
        method,
        headers: headers ?? (await gm()),
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      deps,
    );

  it("shows one person's access to people with team.manage", async () => {
    const res = await call("GET", `/v1/team/members/${MEMBER}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ member: { membershipId: MEMBER } });
  });

  it("refuses people without team.manage", async () => {
    const res = await call("GET", `/v1/team/members/${MEMBER}`, undefined, {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": NORTH,
    });
    expect(res.status).toBe(403);
  });

  it("answers 404 for an unknown or malformed member", async () => {
    expect((await call("GET", `/v1/team/members/${KEY}`)).status).toBe(404);
    expect((await call("GET", "/v1/team/members/nope")).status).toBe(404);
  });

  it("changes role, scope and status in that order", async () => {
    memberChanges.length = 0;
    const res = await call("PATCH", `/v1/team/members/${MEMBER}`, {
      status: "suspended",
      recordScope: "assigned",
      role: "dispatcher",
    });
    expect(res.status).toBe(200);
    expect(memberChanges).toEqual([
      ["role", "dispatcher"],
      ["scope", "assigned"],
      ["status", "suspended"],
    ]);
  });

  it("refuses an empty change", async () => {
    const res = await call("PATCH", `/v1/team/members/${MEMBER}`, {});
    expect(res.status).toBe(422);
  });

  it("grants, denies and clears one permission", async () => {
    memberChanges.length = 0;
    for (const effect of ["grant", "deny", null]) {
      const res = await call("PUT", `/v1/team/members/${MEMBER}/overrides/invoices.view`, {
        effect,
      });
      expect(res.status).toBe(200);
    }
    expect(memberChanges.map((c) => c[1])).toEqual([
      "invoices.view=grant",
      "invoices.view=deny",
      "invoices.view=null",
    ]);
  });

  it("refuses a malformed permission or effect", async () => {
    const bad = await call("PUT", `/v1/team/members/${MEMBER}/overrides/DROP%20TABLE`, {
      effect: "grant",
    });
    expect(bad.status).toBe(422);
    const effect = await call("PUT", `/v1/team/members/${MEMBER}/overrides/jobs.view`, {
      effect: "maybe",
    });
    expect(effect.status).toBe(422);
  });
});

describe("custom roles", () => {
  const headers = async (sub = AVERY, aal: "aal1" | "aal2" = "aal2") => ({
    authorization: `Bearer ${await token({ sub, aal })}`,
    "x-company-id": NORTH,
    "content-type": "application/json",
  });
  const call = (method: string, path: string, h: Record<string, string>, body?: unknown) =>
    handleRequest(
      new Request(`http://localhost${path}`, {
        method,
        headers: h,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      deps,
    );
  const role = {
    name: " Lead tech ",
    basedOn: "technician",
    permissions: ["jobs.view", "jobs.edit"],
    recordScope: "all",
    limits: { spendMinor: 50000, refundMinor: null, discountBp: 500 },
  };

  it("lets an owner make a role, once per request key", async () => {
    const h = { ...(await headers()), "idempotency-key": KEY };
    const first = await call("POST", "/v1/roles", h, role);
    expect(first.status).toBe(201);
    const made = (await first.json()) as { role: { id: string; name: string } };
    expect(made.role.name).toBe("Lead tech");
    const again = (await (await call("POST", "/v1/roles", h, role)).json()) as typeof made;
    expect(again.role.id).toBe(made.role.id);
  });

  it("needs an idempotency key to make a role", async () => {
    const res = await call("POST", "/v1/roles", await headers(), { ...role, name: "Other" });
    expect(res.status).toBe(400);
  });

  it("refuses a role made from owner", async () => {
    const h = { ...(await headers()), "idempotency-key": crypto.randomUUID() };
    const res = await call("POST", "/v1/roles", h, { ...role, basedOn: "owner" });
    expect(res.status).toBe(422);
  });

  it("refuses general managers, who lack roles.manage", async () => {
    const h = { ...(await headers(CASEY, "aal1")), "idempotency-key": crypto.randomUUID() };
    expect((await call("POST", "/v1/roles", h, role)).status).toBe(403);
  });

  it("lists roles for anyone who sees the team", async () => {
    const res = await call("GET", "/v1/roles", await headers(CASEY, "aal1"));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { roles: unknown[] }).roles).toHaveLength(1);
    const tech = await call("GET", "/v1/roles", await headers(BLAIR, "aal1"));
    expect(tech.status).toBe(403);
  });

  it("changes and deletes a role", async () => {
    const [id] = customRoles.keys();
    const put = await call("PUT", `/v1/roles/${id}`, await headers(), {
      ...role,
      name: "Senior tech",
    });
    expect(put.status).toBe(200);
    expect(((await put.json()) as { role: { name: string } }).role.name).toBe("Senior tech");
    expect((await call("DELETE", `/v1/roles/${id}`, await headers())).status).toBe(204);
    expect((await call("DELETE", `/v1/roles/${id}`, await headers())).status).toBe(404);
    expect((await call("PUT", "/v1/roles/nope", await headers(), role)).status).toBe(404);
  });
});

describe("onboarding", () => {
  const owner = async () => ({
    authorization: `Bearer ${await token({ aal: "aal2" })}`,
    "x-company-id": NORTH,
    "content-type": "application/json",
  });
  const call = (method: string, path: string, h: Record<string, string>, body?: unknown) =>
    handleRequest(
      new Request(`http://localhost${path}`, {
        method,
        headers: h,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      deps,
    );
  type Body = { onboarding: { steps: Record<string, string> } };

  it("shows progress to people who can change the company", async () => {
    const res = await call("GET", "/v1/onboarding", await owner());
    expect(res.status).toBe(200);
    expect(((await res.json()) as Body).onboarding.steps).toEqual({ company: "done" });
    const tech = await call("GET", "/v1/onboarding", {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": NORTH,
    });
    expect(tech.status).toBe(403);
  });

  it("finishes the services step when the service area is saved", async () => {
    const res = await call("PUT", "/v1/company/services", await owner(), {
      categories: ["commercial"],
      serviceRadiusMiles: 40,
      servicePostalCodes: ["78701"],
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as Body).onboarding.steps["services"]).toBe("done");
  });

  it("checks the service area and settings", async () => {
    const bad = await call("PUT", "/v1/company/services", await owner(), {
      categories: [],
      serviceRadiusMiles: 9000,
      servicePostalCodes: ["<b>"],
    });
    expect(bad.status).toBe(422);
    const settings = await call("PUT", "/v1/company/settings", await owner(), {
      phone: "512 555 0100",
      contactEmail: "",
      website: "",
      units: "metric",
    });
    expect(((await settings.json()) as Body).onboarding.steps["settings"]).toBe("done");
  });

  it("skips a step and puts it back", async () => {
    const skip = await call("PUT", "/v1/onboarding/import", await owner(), { status: "skipped" });
    expect(((await skip.json()) as Body).onboarding.steps["import"]).toBe("skipped");
    const back = await call("PUT", "/v1/onboarding/import", await owner(), { status: null });
    expect(((await back.json()) as Body).onboarding.steps["import"]).toBeUndefined();
    expect(
      (await call("PUT", "/v1/onboarding/company", await owner(), { status: null })).status,
    ).toBe(404);
    expect(
      (await call("PUT", "/v1/onboarding/nope", await owner(), { status: "done" })).status,
    ).toBe(404);
  });
});

describe("workspace and interface mode", () => {
  const as = async (sub: string, aal: "aal1" | "aal2" = "aal1") => ({
    authorization: `Bearer ${await token({ sub, aal })}`,
    "x-company-id": NORTH,
    "content-type": "application/json",
  });
  const call = (method: string, h: Record<string, string>, body?: unknown) =>
    handleRequest(
      new Request("http://localhost/v1/workspace", {
        method,
        headers: h,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      deps,
    );
  type Body = { workspace: WorkspacePreferences };

  it("gives field roles the field workspace in Simple mode by default", async () => {
    const res = await call("GET", await as(BLAIR));
    expect(res.status).toBe(200);
    expect(((await res.json()) as Body).workspace).toEqual({
      workspace: "field",
      mode: "simple",
      defaultMode: "simple",
      chosen: false,
    });
  });

  it("gives owners the owner workspace in Professional mode by default", async () => {
    const res = await call("GET", await as(AVERY, "aal2"));
    expect(((await res.json()) as Body).workspace).toMatchObject({
      workspace: "owner",
      mode: "professional",
    });
  });

  it("lets anyone choose their own mode and go back to the default", async () => {
    const set = await call("PUT", await as(BLAIR), { mode: "advanced" });
    expect(set.status).toBe(200);
    expect(((await set.json()) as Body).workspace).toMatchObject({
      mode: "advanced",
      chosen: true,
    });
    const again = await call("GET", await as(BLAIR));
    expect(((await again.json()) as Body).workspace.mode).toBe("advanced");
    // The owner's mode is their own.
    const owner = await call("GET", await as(AVERY, "aal2"));
    expect(((await owner.json()) as Body).workspace.mode).toBe("professional");
    const reset = await call("PUT", await as(BLAIR), { mode: null });
    expect(((await reset.json()) as Body).workspace).toMatchObject({
      mode: "simple",
      chosen: false,
    });
  });

  it("refuses unknown modes and other companies", async () => {
    const bad = await call("PUT", await as(BLAIR), { mode: "expert" });
    expect(bad.status).toBe(422);
    const other = await call("GET", { ...(await as(BLAIR)), "x-company-id": SOUTH });
    expect(other.status).toBe(404);
  });
});

describe("CSV imports", () => {
  const owner = async (key?: string) => ({
    authorization: `Bearer ${await token({ aal: "aal2" })}`,
    "x-company-id": NORTH,
    "content-type": "application/json",
    ...(key ? { "idempotency-key": key } : {}),
  });
  const post = async (body: unknown, key?: string, h?: Record<string, string>) =>
    handleRequest(
      new Request("http://localhost/v1/imports", {
        method: "POST",
        headers: h ?? (await owner(key)),
        body: JSON.stringify(body),
      }),
      deps,
    );
  type Body = { import: ImportRun };
  const RUN = "44444444-4444-4444-8444-444444444444";
  const rows = [
    { email: "imp-one@example.test", role: "Technician" },
    { email: "not an email", role: "Technician" },
    { email: "imp-two@example.test", role: "Owner" },
    { email: "imp-one@example.test", role: "Dispatcher" },
    { email: "imp-three@example.test", role: "dispatcher" },
  ];

  it("checks every row again, imports the good ones and records the rest", async () => {
    const before = invites.size;
    const mailBefore = sentMail.length;
    const res = await post({ kind: "team_invites", fileName: "team.csv", rows }, RUN);
    expect(res.status).toBe(201);
    const run = ((await res.json()) as Body).import;
    expect(run).toMatchObject({
      status: "completed",
      totalRows: 5,
      importedRows: 2,
      failedRows: 3,
    });
    expect(run.errors).toEqual([
      { line: 3, message: "Enter a valid email address" },
      { line: 4, message: '"Owner" isn\'t a role here' },
      { line: 5, message: "This email is listed twice" },
    ]);
    expect(invites.size).toBe(before + 2);
    expect(sentMail.length).toBe(mailBefore + 2);
  });

  it("returns the same run on a retry without inviting again", async () => {
    const before = invites.size;
    const res = await post({ kind: "team_invites", fileName: "team.csv", rows }, RUN);
    expect(res.status).toBe(200);
    expect(((await res.json()) as Body).import.importedRows).toBe(2);
    expect(invites.size).toBe(before);
  });

  it("gives each row its own stable key", async () => {
    expect(await rowRequestKey(RUN, 2)).toBe(await rowRequestKey(RUN, 2));
    expect(await rowRequestKey(RUN, 2)).not.toBe(await rowRequestKey(RUN, 3));
    expect(await rowRequestKey(RUN, 2)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab]/);
  });

  it("says why a row the database refuses wasn't imported", async () => {
    const res = await post(
      { kind: "team_invites", fileName: "again.csv", rows: [rows[0]] },
      "55555555-5555-4555-8555-555555555555",
    );
    const run = ((await res.json()) as Body).import;
    expect(run.errors).toEqual([{ line: 2, message: "Already has an open invite" }]);
  });

  it("needs a key, valid input, a size limit and permission", async () => {
    expect((await post({ kind: "team_invites", fileName: "t.csv", rows })).status).toBe(400);
    expect((await post({ kind: "customers", fileName: "t.csv", rows }, RUN)).status).toBe(422);
    const many = Array.from({ length: 101 }, (_, i) => ({
      email: `m${i}@x.test`,
      role: "Technician",
    }));
    const big = await post({ kind: "team_invites", fileName: "t.csv", rows: many }, RUN);
    expect(big.status).toBe(422);
    const tech = await post({ kind: "team_invites", fileName: "t.csv", rows }, RUN, {
      authorization: `Bearer ${await token({ sub: BLAIR })}`,
      "x-company-id": NORTH,
      "content-type": "application/json",
      "idempotency-key": RUN,
    });
    expect(tech.status).toBe(403);
  });

  it("lists runs and opens one", async () => {
    const list = await handleRequest(
      new Request("http://localhost/v1/imports", { headers: await owner() }),
      deps,
    );
    const runs = ((await list.json()) as { imports: ImportRun[] }).imports;
    expect(runs.length).toBeGreaterThanOrEqual(2);
    expect(runs[0]?.errors).toBeUndefined();
    const one = await handleRequest(
      new Request(`http://localhost/v1/imports/${runs[0]?.id}`, { headers: await owner() }),
      deps,
    );
    expect(((await one.json()) as Body).import.errors).toBeDefined();
    const missing = await handleRequest(
      new Request("http://localhost/v1/imports/not-a-uuid", { headers: await owner() }),
      deps,
    );
    expect(missing.status).toBe(404);
  });
});

describe("business settings", () => {
  const as = async (sub: string, aal: "aal1" | "aal2" = "aal1") => ({
    authorization: `Bearer ${await token({ sub, aal })}`,
    "x-company-id": NORTH,
    "content-type": "application/json",
  });
  const call = (method: string, h: Record<string, string>, body?: unknown) =>
    handleRequest(
      new Request("http://localhost/v1/company/business-settings", {
        method,
        headers: h,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      deps,
    );
  const week = Array.from({ length: 7 }, (_, d) =>
    d === 0 || d === 6 ? { closed: true } : { closed: false, open: "08:00", close: "17:00" },
  );
  const input = {
    hours: week,
    tax: { label: "GST", defaultRateBp: 500, registration: "123", pricesIncludeTax: true },
    formats: { currency: "CAD", dateFormat: "ymd", weekStartsOn: 1 },
  };

  it("lets the owner save them and everyone read them", async () => {
    const put = await call("PUT", await as(AVERY, "aal2"), input);
    expect(put.status).toBe(200);
    const read = await call("GET", await as(BLAIR));
    expect(read.status).toBe(200);
    const body = (await read.json()) as { settings: BusinessSettings };
    expect(body.settings.formats.currency).toBe("CAD");
    expect(body.settings.hours?.[0]).toEqual({ closed: true });
  });

  it("refuses technicians and bad input", async () => {
    expect((await call("PUT", await as(BLAIR), input)).status).toBe(403);
    const bad = await call("PUT", await as(AVERY, "aal2"), {
      ...input,
      hours: [{ closed: false, open: "18:00", close: "09:00" }, ...week.slice(1)],
    });
    expect(bad.status).toBe(422);
  });
});

describe("permission matrix", () => {
  // Every company route that needs a permission, for every role: refused
  // (403) exactly when the role's template lacks it. Bodies are left empty,
  // so allowed calls stop at input checks and change nothing.
  const ANY = "66666666-6666-4666-8666-666666666666";
  const routes: [string, string, Permission | null][] = [
    ["GET", "/v1/onboarding", "company.edit"],
    ["PUT", "/v1/onboarding/services", "company.edit"],
    ["PUT", "/v1/company/services", "company.edit"],
    ["PUT", "/v1/company/settings", "company.edit"],
    ["PUT", "/v1/company/business-settings", "company.edit"],
    ["GET", "/v1/team", "team.view"],
    ["POST", "/v1/invites", "team.invite"],
    ["GET", `/v1/team/members/${ANY}`, "team.manage"],
    ["GET", "/v1/roles", "team.view"],
    ["PUT", `/v1/roles/${ANY}`, "roles.manage"],
    ["GET", "/v1/imports", "data.import"],
    ["POST", "/v1/imports", "data.import"],
    ["GET", `/v1/imports/${ANY}`, "data.import"],
    ["GET", "/v1/workspace", null],
    ["GET", "/v1/company/business-settings", null],
  ];

  it.each(COMPANY_ROLES.map((r) => [r]))("matches the %s template", async (role) => {
    const sub = crypto.randomUUID();
    memberships[sub] = [{ companyId: NORTH, companyName: "North Air", role }];
    const granted = resolvePermissions({ role, aal: "aal2" }).permissions;
    const headers = {
      authorization: `Bearer ${await token({ sub, aal: "aal2" })}`,
      "x-company-id": NORTH,
      "content-type": "application/json",
    };
    for (const [method, path, permission] of routes) {
      const res = await handleRequest(
        new Request(`http://localhost${path}`, {
          method,
          headers,
          ...(method === "GET" ? {} : { body: "{}" }),
        }),
        deps,
      );
      const allowed = permission === null || granted.includes(permission);
      expect([role, method, path, res.status === 403]).toEqual([role, method, path, !allowed]);
    }
  });
});
