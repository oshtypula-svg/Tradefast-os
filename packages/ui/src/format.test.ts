import { describe, expect, it } from "vitest";
import { formatMoney, formatPercent, formatQuantity, initials } from "./format";

describe("formatMoney", () => {
  it("formats integer cents", () => {
    expect(formatMoney(1234567)).toBe("$12,345.67");
    expect(formatMoney(0)).toBe("$0.00");
    expect(formatMoney(-2500)).toBe("-$25.00");
  });

  it("shows a sign for variances when asked", () => {
    expect(formatMoney(2500, { signed: true })).toBe("+$25.00");
  });

  it("respects currencies with no minor unit", () => {
    expect(formatMoney(1500, { currency: "JPY", locale: "ja-JP" })).toBe("￥1,500");
  });

  it("rejects fractional cents", () => {
    expect(() => formatMoney(12.5)).toThrow();
  });
});

describe("formatQuantity / formatPercent", () => {
  it("formats quantities with units", () => {
    expect(formatQuantity(2.5, "lb")).toBe("2.5 lb");
    expect(formatQuantity(1200)).toBe("1,200");
  });

  it("formats margins as percentages", () => {
    expect(formatPercent(0.4235)).toBe("42.4%");
  });
});

describe("initials", () => {
  it("takes first and last name initials", () => {
    expect(initials("Maria de la Cruz")).toBe("MC");
    expect(initials("  jo  ")).toBe("J");
    expect(initials("")).toBe("?");
  });
});
