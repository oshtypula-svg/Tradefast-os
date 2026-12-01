import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Principal } from "./auth";
import { handleRequest, type Deps } from "./index";
import { supabaseMembershipStore, type Membership } from "./tenancy";

const ISSUER = "http://127.0.0.1:54321/auth/v1";
const AVERY = "a0000000-0000-4000-8000-00000000000a";
const NORTH = "11111111-1111-4111-8111-111111111111";
const SOUTH = "22222222-2222-4222-8222-222222222222";

let signingKey: CryptoKey;
let otherKey: CryptoKey;
let deps: Deps;

const memberships: Record<string, Membership[]> = {
  [AVERY]: [{ companyId: NORTH, companyName: "North Air", role: "owner" }],
};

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
    },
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
  } = {},
): Promise<string> {
  return new SignJWT({
    role: overrides.role ?? "authenticated",
    email: "avery@example.test",
    aal: "aal1",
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
      authorization: `Bearer ${await token()}`,
      "x-company-id": NORTH.toUpperCase(),
    });
    expect(await res.json()).toEqual({ company: { id: NORTH, name: "North Air" }, role: "owner" });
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
});
