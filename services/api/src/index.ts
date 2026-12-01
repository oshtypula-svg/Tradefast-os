/**
 * TradeFast API (Cloudflare Worker). Every route except /health needs a
 * verified Supabase access token. Company routes also need X-Company-Id, and
 * the server confirms membership before anything else runs.
 */
import { createRemoteJWKSet } from "jose";
import { bearerToken, verifyAccessToken, type Principal, type TokenVerifier } from "./auth";
import { ApiError, errorResponse, json, preflight, withCors } from "./http";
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
): Promise<{ principal: Principal; membership: Membership }> {
  const { principal, token } = await authenticate(ctx);
  const companyId = requestedCompanyId(ctx.request);
  const membership = await requireMembership(ctx.deps.memberships, principal, token, companyId);
  return { principal, membership };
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
  // The company named in X-Company-Id, if the caller belongs to it.
  "/v1/company": {
    GET: async (ctx) => {
      const { membership } = await authenticateForCompany(ctx);
      return json(
        {
          company: { id: membership.companyId, name: membership.companyName },
          role: membership.role,
        },
        ctx.requestId,
      );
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
          response = errorResponse(error.code, requestId);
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
