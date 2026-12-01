import { describe, expect, it } from "vitest";
import { OFFLINE_SYNC_PACKAGE } from "./index";

describe("@tradefast/offline-sync", () => {
  it("is wired into the workspace", () => {
    expect(OFFLINE_SYNC_PACKAGE).toBe("@tradefast/offline-sync");
  });
});
