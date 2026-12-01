/**
 * TradeFast API entry point. Phase 00 exposes only a health check; every
 * other route returns 404 until its phase is approved.
 */
export function handleRequest(request: Request): Response {
  const url = new URL(request.url);

  if (request.method === "GET" && url.pathname === "/health") {
    return Response.json({ status: "ok", service: "tradefast-api" });
  }

  return Response.json({ error: "not_found" }, { status: 404 });
}

export default {
  fetch: (request: Request): Response => handleRequest(request),
};
