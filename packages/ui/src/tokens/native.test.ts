import { describe, expect, it } from "vitest";
import { nativeFontFamily, nativeTextStyle } from "./native";

describe("nativeTextStyle", () => {
  it("maps variants to an Inter weight and size", () => {
    expect(nativeTextStyle("body")).toEqual({
      fontFamily: nativeFontFamily.regular,
      fontSize: 16,
      lineHeight: 24,
    });
    expect(nativeTextStyle("title").fontFamily).toBe(nativeFontFamily.semibold);
  });

  it("adds tabular figures for numbers", () => {
    expect(nativeTextStyle("body", true).fontVariant).toEqual(["tabular-nums"]);
    expect(nativeTextStyle("body").fontVariant).toBeUndefined();
  });
});
