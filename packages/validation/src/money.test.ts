import { describe, expect, it } from "vitest";
import { bpToInput, minorToInput, parseMoneyToMinor, parsePercentToBp } from "./money";

describe("typed amounts", () => {
  it("reads dollars into cents without floats", () => {
    expect(parseMoneyToMinor("$1,250.5")).toEqual({ ok: true, value: 125050 });
    expect(parseMoneyToMinor("0.07")).toEqual({ ok: true, value: 7 });
    expect(parseMoneyToMinor("  ")).toEqual({ ok: true, value: null });
    expect(parseMoneyToMinor("12.345").ok).toBe(false);
    expect(parseMoneyToMinor("-5").ok).toBe(false);
    expect(parseMoneyToMinor("1e5").ok).toBe(false);
  });

  it("reads percents into basis points", () => {
    expect(parsePercentToBp("12.5%")).toEqual({ ok: true, value: 1250 });
    expect(parsePercentToBp("100")).toEqual({ ok: true, value: 10000 });
    expect(parsePercentToBp("100.01").ok).toBe(false);
    expect(parsePercentToBp("")).toEqual({ ok: true, value: null });
  });

  it("puts stored amounts back in a field", () => {
    expect(minorToInput(125050)).toBe("1250.50");
    expect(minorToInput(50000)).toBe("500");
    expect(minorToInput(null)).toBe("");
    expect(bpToInput(1250)).toBe("12.5");
    expect(bpToInput(500)).toBe("5");
  });
});
