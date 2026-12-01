import { describe, expect, it } from "vitest";
import { NOTIFICATIONS_PACKAGE } from "./index";

describe("@tradefast/notifications", () => {
  it("is wired into the workspace", () => {
    expect(NOTIFICATIONS_PACKAGE).toBe("@tradefast/notifications");
  });
});
