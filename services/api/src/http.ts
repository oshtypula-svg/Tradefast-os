/** Error codes the API returns. Clients branch on these, never on messages. */
export type ErrorCode =
  | "not_found"
  | "method_not_allowed"
  | "unauthenticated"
  | "invalid_token"
  | "token_expired"
  | "company_required"
  | "invalid_company_id"
  | "not_a_member"
  | "upstream_unavailable"
  | "internal_error";

const STATUS: Record<ErrorCode, number> = {
  not_found: 404,
  method_not_allowed: 405,
  unauthenticated: 401,
  invalid_token: 401,
  token_expired: 401,
  company_required: 400,
  invalid_company_id: 400,
  // 404, not 403, so a caller cannot tell whether a company exists.
  not_a_member: 404,
  upstream_unavailable: 503,
  internal_error: 500,
};

export class ApiError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
    this.name = "ApiError";
  }

  get status(): number {
    return STATUS[this.code];
  }
}

export function errorResponse(code: ErrorCode, requestId: string): Response {
  const headers: Record<string, string> = { "x-request-id": requestId };
  if (STATUS[code] === 401) {
    headers["www-authenticate"] =
      `Bearer error="${code === "unauthenticated" ? "invalid_request" : "invalid_token"}"`;
  }
  return Response.json({ error: code, requestId }, { status: STATUS[code], headers });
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
      "access-control-allow-methods": "GET, POST, PATCH, DELETE",
      "access-control-allow-headers": "authorization, content-type, x-company-id",
      "access-control-max-age": "600",
      vary: "Origin",
    },
  });
}
