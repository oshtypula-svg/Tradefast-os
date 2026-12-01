import { describe, expect, it } from "vitest";
import { handleRequest } from "./index";

describe("@tradefast/api", () => {
  it("answers the health check", async () => {
    const res = handleRequest(new Request("http://localhost/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", service: "tradefast-api" });
  });

  it("returns 404 for unknown routes", () => {
    const res = handleRequest(new Request("http://localhost/customers"));
    expect(res.status).toBe(404);
  });
});
