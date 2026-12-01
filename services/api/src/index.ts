/**
 * TradeFast API (Cloudflare Worker). Every route except /health needs a
 * verified Supabase access token. Company routes also need X-Company-Id, and
 * the server confirms membership before anything else runs.
 */
import { COMPANY_PROFILE_EDITORS } from "@tradefast/types";
import { companyProfileInput, createCompanyInput, fieldErrors } from "@tradefast/validation";
import { createRemoteJWKSet } from "jose";
import type { z } from "zod";
import { bearerToken, isUuid, verifyAccessToken, type Principal, type TokenVerifier } from "./auth";
import { supabaseCompanyStore, type CompanyStore } from "./companies";
import { ApiError, errorResponse, json, preflight, readJson, withCors } from "./http";
import {
  requestedCompanyId,
  requireMembership,
  supabaseMembershipStore,
  type Membership,
  type MembershipStore,
} from "./tenancy";

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  /** Comma-separated web origins allowed to call the API from a browser. */
  ALLOWED_ORIGINS?: string;
}

export interface Deps {
  verifier: TokenVerifier;
  memberships: MembershipStore;
  companies: CompanyStore;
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
  return { principal, token };
}

async function authenticateForCompany(
  ctx: Context,
): Promise<{ principal: Principal; token: string; membership: Membership }> {
  const { principal, token } = await authenticate(ctx);
  const companyId = requestedCompanyId(ctx.request);
  const membership = await requireMembership(ctx.deps.memberships, principal, token, companyId);
  return { principal, token, membership };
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

type Handler = (ctx: Context) => Promise<Response>;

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
  // Set up a new company. The caller becomes its owner.
  "/v1/companies": {
    POST: async (ctx) => {
      const { token } = await authenticate(ctx);
      const key = idempotencyKey(ctx.request);
      const input = await parseBody(ctx, createCompanyInput);
      const id = await ctx.deps.companies.create(token, input, key);
      const company = await ctx.deps.companies.get(token, id);
      if (!company) throw new ApiError("upstream_unavailable");
      return json({ company, role: "owner" }, ctx.requestId, 201);
    },
  },
  // The company named in X-Company-Id, if the caller belongs to it.
  "/v1/company": {
    GET: async (ctx) => {
      const { token, membership } = await authenticateForCompany(ctx);
      const company = await ctx.deps.companies.get(token, membership.companyId);
      if (!company) throw new ApiError("not_a_member");
      return json({ company, role: membership.role }, ctx.requestId);
    },
    PATCH: async (ctx) => {
      const { token, membership } = await authenticateForCompany(ctx);
      if (!(COMPANY_PROFILE_EDITORS as readonly string[]).includes(membership.role)) {
        throw new ApiError("not_allowed");
      }
      const input = await parseBody(ctx, companyProfileInput);
      const company = await ctx.deps.companies.update(token, membership.companyId, input);
      if (!company) throw new ApiError("not_allowed");
      return json({ company, role: membership.role }, ctx.requestId);
    },
  },
};

export async function handleRequest(request: Request, deps: Deps): Promise<Response> {
  const requestId = deps.newRequestId?.() ?? crypto.randomUUID();
  const origin = request.headers.get("origin");

  if (request.method === "OPTIONS") return preflight(origin, deps.allowedOrigins);

  const path = new URL(request.url).pathname;
  const route = routes[path];
  let response: Response;
  if (!route) {
    response = errorResponse("not_found", requestId);
  } else {
    const handler = route[request.method];
    if (!handler) {
      response = errorResponse("method_not_allowed", requestId);
    } else {
      try {
        response = await handler({ request, requestId, deps });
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
  const key = `${env.SUPABASE_URL}|${env.SUPABASE_PUBLISHABLE_KEY}|${env.ALLOWED_ORIGINS ?? ""}`;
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
