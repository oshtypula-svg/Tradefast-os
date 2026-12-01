import { describe, expect, it } from "vitest";
import { companyId, moneyMinorUnits } from "./index";

describe("@tradefast/validation", () => {
  it("accepts integer cents and rejects fractional amounts", () => {
    expect(moneyMinorUnits.safeParse(12999).success).toBe(true);
    expect(moneyMinorUnits.safeParse(129.99).success).toBe(false);
  });

  it("requires a UUID company id", () => {
    expect(companyId.safeParse("6f1c9a1e-3b2d-4c8e-9f0a-1b2c3d4e5f60").success).toBe(true);
    expect(companyId.safeParse("company-1").success).toBe(false);
  });
});
