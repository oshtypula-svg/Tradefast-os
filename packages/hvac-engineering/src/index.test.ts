import { describe, expect, it } from "vitest";
import { HVAC_ENGINEERING_PACKAGE } from "./index";

describe("@tradefast/hvac-engineering", () => {
  it("is wired into the workspace", () => {
    expect(HVAC_ENGINEERING_PACKAGE).toBe("@tradefast/hvac-engineering");
  });
});
