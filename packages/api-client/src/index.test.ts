import { describe, expect, it } from "vitest";
import { API_CLIENT_PACKAGE } from "./index";

describe("@tradefast/api-client", () => {
  it("is wired into the workspace", () => {
    expect(API_CLIENT_PACKAGE).toBe("@tradefast/api-client");
  });
});
