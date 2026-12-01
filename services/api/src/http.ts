import type { ApiErrorCode } from "@tradefast/types";

/** Error codes the API returns; shared with clients via @tradefast/types. */
export type ErrorCode = ApiErrorCode;

const STATUS: Record<ErrorCode, number> = {
  not_found: 404,
  method_not_allowed: 405,
  unauthenticated: 401,
  invalid_token: 401,
  token_expired: 401,
  session_revoked: 401,
  // 403: the person is signed in but must pass two-step sign-in first.
  mfa_required: 403,
  company_required: 400,
  invalid_company_id: 400,
  // 404, not 403, so a caller cannot tell whether a company exists.
  not_a_member: 404,
  not_allowed: 403,
  invalid_input: 422,
  idempotency_key_required: 400,
  rate_limited: 429,
  // 409: the request clashes with the team as it is now.
  seat_limit_reached: 409,
  already_on_team: 409,
  already_invited: 409,
  invite_not_found: 404,
  member_not_found: 404,
  role_not_found: 404,
  role_name_taken: 409,
  import_not_found: 404,
  // 410: the link was used, cancelled or expired.
  invite_closed: 410,
  invite_wrong_account: 403,
  upstream_unavailable: 503,
  internal_error: 500,
};

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    /** For invalid_input: one message per field, safe to show people. */
    readonly fields?: Record<string, string>,
  ) {
    super(code);
    this.name = "ApiError";
  }

  get status(): number {
    return STATUS[this.code];
  }
}

export function errorResponse(
  code: ErrorCode,
  requestId: string,
  fields?: Record<string, string>,
): Response {
  const headers: Record<string, string> = { "x-request-id": requestId };
  if (STATUS[code] === 401) {
    headers["www-authenticate"] =
      `Bearer error="${code === "unauthenticated" ? "invalid_request" : "invalid_token"}"`;
  }
  const body = fields ? { error: code, requestId, fields } : { error: code, requestId };
  return Response.json(body, { status: STATUS[code], headers });
}

export function json(body: unknown, requestId: string, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "x-request-id": requestId, "cache-control": "no-store" },
  });
}

/** Adds CORS headers when the request comes from an allowed web origin. */
export function withCors(
  response: Response,
  origin: string | null,
  allowed: readonly string[],
): Response {
  if (!origin || !allowed.includes(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-allow-credentials", "false");
  headers.set("access-control-expose-headers", "x-request-id");
  headers.append("vary", "Origin");
  return new Response(response.body, { status: response.status, headers });
}

export function preflight(origin: string | null, allowed: readonly string[]): Response {
  if (!origin || !allowed.includes(origin)) return new Response(null, { status: 403 });
  return new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE",
      "access-control-allow-headers": "authorization, content-type, x-company-id, idempotency-key",
      "access-control-max-age": "600",
      vary: "Origin",
    },
  });
}

/** Largest JSON body the API accepts, in bytes. */
export const MAX_BODY_BYTES = 16 * 1024;

/** Reads a JSON body, refusing anything too large or not JSON. */
export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new ApiError("invalid_input", { form: "Send the request as JSON" });
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new ApiError("invalid_input", { form: "The request is too large" });
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError("invalid_input", { form: "The request is not valid JSON" });
  }
}
