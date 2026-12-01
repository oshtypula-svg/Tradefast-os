import { describe, expect, it } from "vitest";
import { CALCULATIONS_PACKAGE } from "./index";

describe("@tradefast/calculations", () => {
  it("is wired into the workspace", () => {
    expect(CALCULATIONS_PACKAGE).toBe("@tradefast/calculations");
  });
});
