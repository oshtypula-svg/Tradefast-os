import { describe, expect, it } from "vitest";
import { isPublicPath, safeNext } from "./env";

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/estimates/sample?tab=2")).toBe("/estimates/sample?tab=2");
  });

  it("refuses anything that could leave the site", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "evil",
      "",
      null,
      undefined,
    ]) {
      expect(safeNext(bad)).toBe("/");
    }
  });

  it("does not bounce back to sign-in pages", () => {
    expect(safeNext("/sign-in")).toBe("/");
    expect(safeNext("/auth/confirm?x=1")).toBe("/");
  });
});

describe("isPublicPath", () => {
  it("knows which pages need no sign-in", () => {
    for (const path of [
      "/sign-in",
      "/sign-in/code",
      "/sign-up",
      "/forgot-password",
      "/auth/confirm",
      "/styleguide",
    ]) {
      expect(isPublicPath(path)).toBe(true);
    }
  });

  it("protects everything else", () => {
    for (const path of ["/", "/estimates/sample", "/settings", "/sign-inx", "/styleguidex"]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });
});
