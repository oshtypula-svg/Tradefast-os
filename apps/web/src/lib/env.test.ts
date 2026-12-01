import { describe, expect, it } from "vitest";
import { isPublicPath, pickCompany, safeNext } from "./env";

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

describe("pickCompany", () => {
  const north = { companyId: "n", companyName: "North Air", role: "owner" as const };
  const south = { companyId: "s", companyName: "South Heat", role: "technician" as const };

  it("uses the remembered company when the person belongs to it", () => {
    expect(pickCompany([north, south], "s")).toBe(south);
  });

  it("falls back to the first company for a stale or forged cookie", () => {
    expect(pickCompany([north, south], "someone-elses")).toBe(north);
    expect(pickCompany([north, south], undefined)).toBe(north);
  });

  it("returns null for a person with no company yet", () => {
    expect(pickCompany([], "n")).toBeNull();
  });
});
