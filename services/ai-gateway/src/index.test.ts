import { describe, expect, it } from "vitest";
import { AI_GATEWAY_PACKAGE } from "./index";

describe("@tradefast/ai-gateway", () => {
  it("is wired into the workspace", () => {
    expect(AI_GATEWAY_PACKAGE).toBe("@tradefast/ai-gateway");
  });
});
