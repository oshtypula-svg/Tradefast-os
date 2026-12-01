import { describe, expect, it } from "vitest";
import { TYPES_PACKAGE } from "./index";

describe("@tradefast/types", () => {
  it("is wired into the workspace", () => {
    expect(TYPES_PACKAGE).toBe("@tradefast/types");
  });
});
