import { describe, expect, it } from "vitest";
import { INTEGRATIONS_PACKAGE } from "./index";

describe("@tradefast/integrations", () => {
  it("is wired into the workspace", () => {
    expect(INTEGRATIONS_PACKAGE).toBe("@tradefast/integrations");
  });
});
