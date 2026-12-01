import { describe, expect, it } from "vitest";
import { BACKGROUND_JOBS_PACKAGE } from "./index";

describe("@tradefast/background-jobs", () => {
  it("is wired into the workspace", () => {
    expect(BACKGROUND_JOBS_PACKAGE).toBe("@tradefast/background-jobs");
  });
});
