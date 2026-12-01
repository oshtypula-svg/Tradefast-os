import { errors, jwtVerify } from "jose";
import type { JWTVerifyGetKey } from "jose";
import { ApiError } from "./http";

/** The signed-in person, taken only from a verified access token. */
export interface Principal {
  userId: string;
  email: string | null;
  sessionId: string | null;
  /** Authentication assurance level: "aal2" after MFA. */
  aal: "aal1" | "aal2";
}

export interface TokenVerifier {
  keys: JWTVerifyGetKey;
  issuer: string;
  audience: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** Reads the bearer token from the Authorization header. */
export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization");
  if (!header) throw new ApiError("unauthenticated");
  const match = /^Bearer ([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/.exec(header.trim());
  if (!match?.[1]) throw new ApiError("invalid_token");
  return match[1];
}

/**
 * Verifies a Supabase access token: signature against the project's public
 * keys (asymmetric only), issuer, audience and expiry. Never trusts claims
 * from an unverified token.
 */
export async function verifyAccessToken(
  token: string,
  verifier: TokenVerifier,
): Promise<Principal> {
  try {
    const { payload } = await jwtVerify(token, verifier.keys, {
      issuer: verifier.issuer,
      audience: verifier.audience,
      algorithms: ["ES256", "RS256", "EdDSA"],
      requiredClaims: ["sub", "exp"],
      clockTolerance: 5,
    });
    if (typeof payload.sub !== "string" || !isUuid(payload.sub))
      throw new ApiError("invalid_token");
    if (payload["role"] !== "authenticated") throw new ApiError("invalid_token");
    return {
      userId: payload.sub,
      email: typeof payload["email"] === "string" && payload["email"] ? payload["email"] : null,
      sessionId: typeof payload["session_id"] === "string" ? payload["session_id"] : null,
      aal: payload["aal"] === "aal2" ? "aal2" : "aal1",
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof errors.JWTExpired) throw new ApiError("token_expired");
    if (error instanceof errors.JWKSTimeout || error instanceof errors.JWKSInvalid) {
      throw new ApiError("upstream_unavailable");
    }
    throw new ApiError("invalid_token");
  }
}
