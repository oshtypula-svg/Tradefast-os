import { describe, expect, it } from "vitest";
import { APP_NAME } from "./app-info";

describe("@tradefast/mobile", () => {
  it("has an app name", () => {
    expect(APP_NAME).toBe("TradeFast OS");
  });
});
