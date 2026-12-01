import { describe, expect, it } from "vitest";
import { AI_CORE_PACKAGE } from "./index";

describe("@tradefast/ai-core", () => {
  it("is wired into the workspace", () => {
    expect(AI_CORE_PACKAGE).toBe("@tradefast/ai-core");
  });
});
