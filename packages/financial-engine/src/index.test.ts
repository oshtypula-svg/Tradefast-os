import { describe, expect, it } from "vitest";
import { FINANCIAL_ENGINE_PACKAGE } from "./index";

describe("@tradefast/financial-engine", () => {
  it("is wired into the workspace", () => {
    expect(FINANCIAL_ENGINE_PACKAGE).toBe("@tradefast/financial-engine");
  });
});
