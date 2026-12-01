import { describe, expect, it } from "vitest";
import { APP_NAME } from "./app-info";

describe("@tradefast/customer-portal", () => {
  it("has an app name", () => {
    expect(APP_NAME).toBe("TradeFast Customer Portal");
  });
});
