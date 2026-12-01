import { describe, expect, it, vi } from "vitest";
import { ApiClientError, createApiClient } from "./api";

const NORTH = "11111111-1111-4111-8111-111111111111";

function client(fetchImpl: typeof fetch, token: string | null = "tok") {
  const onUnauthorized = vi.fn();
  const api = createApiClient({
    baseUrl: "http://api/",
    getAccessToken: async () => token,
    onUnauthorized,
    fetch: fetchImpl,
  });
  return { api, onUnauthorized };
}

describe("API client", () => {
  it("sends the token and returns /v1/me", async () => {
    const fetchMock = vi.fn(async () => Response.json({ user: { id: "u" }, memberships: [] }));
    const { api } = client(fetchMock);
    expect(await api.me()).toEqual({ user: { id: "u" }, memberships: [] });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api/v1/me");
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer tok");
  });

  it("sends the company id for company routes", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ company: { id: NORTH, name: "N" }, role: "owner" }),
    );
    const { api } = client(fetchMock);
    await api.company(NORTH);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)["x-company-id"]).toBe(NORTH);
  });

  it("does not call the API when signed out", async () => {
    const fetchMock = vi.fn();
    const { api, onUnauthorized } = client(fetchMock, null);
    await expect(api.me()).rejects.toMatchObject({ code: "unauthenticated" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("turns API errors into coded errors and reports expired sessions", async () => {
    const { api, onUnauthorized } = client(async () =>
      Response.json({ error: "token_expired" }, { status: 401, headers: { "x-request-id": "r1" } }),
    );
    const error = await api.me().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ code: "token_expired", status: 401, requestId: "r1" });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("maps unknown error bodies to internal_error", async () => {
    const { api } = client(async () => new Response("<html>bad gateway</html>", { status: 502 }));
    await expect(api.me()).rejects.toMatchObject({ code: "internal_error", status: 502 });
  });

  it("reports network failures", async () => {
    const { api } = client(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(api.me()).rejects.toMatchObject({ code: "network_error", status: 0 });
  });

  it("posts a new company with the idempotency key", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ company: { id: NORTH }, role: "owner" }, { status: 201 }),
    );
    const { api } = client(fetchMock);
    const input = {
      name: "North Air",
      timeZone: "UTC",
      categories: ["commercial" as const],
      countryCode: "US",
    };
    await api.createCompany(input, "key-1");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api/v1/companies");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["idempotency-key"]).toBe("key-1");
    expect(headers["content-type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual(input);
  });

  it("passes field messages from a 422", async () => {
    const { api } = client(async () =>
      Response.json(
        { error: "invalid_input", requestId: "r", fields: { name: "Enter the company name" } },
        { status: 422 },
      ),
    );
    const error = await api.updateCompany(NORTH, {} as never).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).fields).toEqual({ name: "Enter the company name" });
  });

  it("lists devices and signs one out with DELETE", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/v1/sessions")
        ? Response.json({ sessions: [{ id: "s1", current: true }] })
        : new Response(null, { status: 204 }),
    );
    const { api } = client(fetchMock as unknown as typeof fetch);
    expect(await api.sessions()).toEqual([{ id: "s1", current: true }]);
    await api.revokeSession("s2");
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe("http://api/v1/sessions/s2");
    expect(init.method).toBe("DELETE");
  });

  it("reads, makes and uses recovery codes", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/use")) return new Response(null, { status: 204 });
      if (init?.method === "POST")
        return Response.json({ codes: ["ABCDE-FGHJK"] }, { status: 201 });
      return Response.json({ left: 3 });
    });
    const { api } = client(fetchMock as unknown as typeof fetch);
    expect(await api.recoveryCodesLeft()).toBe(3);
    expect(await api.createRecoveryCodes()).toEqual(["ABCDE-FGHJK"]);
    await api.useRecoveryCode("abcde-fghjk");
    const [url, init] = fetchMock.mock.calls[2] as unknown as [string, RequestInit];
    expect(url).toBe("http://api/v1/recovery-codes/use");
    expect(JSON.parse(init.body as string)).toEqual({ code: "abcde-fghjk" });
  });

  it("changes a team member and one of their permissions", async () => {
    const fetchMock = vi.fn(async () => Response.json({ member: { membershipId: "m1" } }));
    const { api } = client(fetchMock as unknown as typeof fetch);
    expect(await api.updateMember(NORTH, "m1", { status: "suspended" })).toEqual({
      membershipId: "m1",
    });
    await api.setMemberOverride(NORTH, "m1", "jobs.view", null);
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0]?.[0]).toBe("http://api/v1/team/members/m1");
    expect(calls[0]?.[1].method).toBe("PATCH");
    expect(calls[1]?.[0]).toBe("http://api/v1/team/members/m1/overrides/jobs.view");
    expect(calls[1]?.[1].method).toBe("PUT");
    expect(JSON.parse(calls[1]?.[1].body as string)).toEqual({ effect: null });
  });

  it("reads and sets the interface mode", async () => {
    const workspace = { workspace: "field", mode: "advanced", defaultMode: "simple", chosen: true };
    const fetchMock = vi.fn(async () => Response.json({ workspace }));
    const { api } = client(fetchMock as unknown as typeof fetch);
    expect(await api.workspace(NORTH)).toEqual(workspace);
    await api.setInterfaceMode(NORTH, null);
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[1]?.[0]).toBe("http://api/v1/workspace");
    expect(calls[1]?.[1].method).toBe("PUT");
    expect(JSON.parse(calls[1]?.[1].body as string)).toEqual({ mode: null });
  });

  it("posts an import with its key and opens a run", async () => {
    const run = { id: "r1", importedRows: 1 };
    const fetchMock = vi.fn(async () => Response.json({ import: run }, { status: 201 }));
    const { api } = client(fetchMock as unknown as typeof fetch);
    const input = {
      kind: "team_invites" as const,
      fileName: "t.csv",
      rows: [{ email: "a@x.test" }],
    };
    expect(await api.createImport(NORTH, input, "key-9")).toEqual(run);
    await api.importRun(NORTH, "r1");
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0]?.[0]).toBe("http://api/v1/imports");
    expect((calls[0]?.[1].headers as Record<string, string>)["idempotency-key"]).toBe("key-9");
    expect(calls[1]?.[0]).toBe("http://api/v1/imports/r1");
  });
});
