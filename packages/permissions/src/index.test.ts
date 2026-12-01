import { describe, expect, it } from "vitest";
import { PERMISSIONS_PACKAGE } from "./index";

describe("@tradefast/permissions", () => {
  it("is wired into the workspace", () => {
    expect(PERMISSIONS_PACKAGE).toBe("@tradefast/permissions");
  });
});
