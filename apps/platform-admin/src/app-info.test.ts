import { describe, expect, it } from "vitest";
import { APP_NAME } from "./app-info";

describe("@tradefast/platform-admin", () => {
  it("has an app name", () => {
    expect(APP_NAME).toBe("TradeFast Platform Admin");
  });
});
