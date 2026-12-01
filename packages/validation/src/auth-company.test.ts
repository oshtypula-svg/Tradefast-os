import { describe, expect, it } from "vitest";
import {
  PASSWORD_MAX_BYTES,
  companyProfileInput,
  createCompanyInput,
  emailCode,
  recoveryCode,
  businessSettingsInput,
  fieldErrors,
  isTimeZone,
  newPasswordInput,
  signInInput,
  signUpInput,
  utf8Length,
  companyServicesInput,
  companySettingsInput,
  customRoleInput,
  postalCodeList,
  memberOverrideInput,
  memberUpdateInput,
  permissionKey,
} from "./index";

describe("sign-up", () => {
  const good = {
    displayName: " Avery Stone ",
    email: " Avery@Example.TEST ",
    password: "correct horse 1",
  };

  it("normalizes email and name", () => {
    expect(signUpInput.parse(good)).toEqual({
      displayName: "Avery Stone",
      email: "avery@example.test",
      password: "correct horse 1",
    });
  });

  it("rejects short, space-only and over-long passwords", () => {
    expect(signUpInput.safeParse({ ...good, password: "short" }).success).toBe(false);
    expect(signUpInput.safeParse({ ...good, password: "           " }).success).toBe(false);
    expect(
      signUpInput.safeParse({ ...good, password: "é".repeat(PASSWORD_MAX_BYTES / 2 + 1) }).success,
    ).toBe(false);
    expect(
      signUpInput.safeParse({ ...good, password: "a".repeat(PASSWORD_MAX_BYTES) }).success,
    ).toBe(true);
  });

  it("does not trim passwords", () => {
    expect(signUpInput.parse({ ...good, password: "  spaced pw  " }).password).toBe(
      "  spaced pw  ",
    );
  });

  it("gives one message per field", () => {
    const result = signUpInput.safeParse({ displayName: "", email: "nope", password: "x" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({
        displayName: "Enter your name",
        email: "Enter a valid email address",
        password: "Use at least 10 characters",
      });
    }
  });
});

describe("utf8Length", () => {
  it("counts bytes like UTF-8", () => {
    expect(utf8Length("abc")).toBe(3);
    expect(utf8Length("é")).toBe(2);
    expect(utf8Length("€")).toBe(3);
    expect(utf8Length("😀")).toBe(4);
  });
});

describe("sign-in and recovery", () => {
  it("accepts any non-empty password on sign-in, so old passwords still work", () => {
    expect(signInInput.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(signInInput.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });

  it("checks that new passwords match", () => {
    const result = newPasswordInput.safeParse({
      password: "new password 1",
      confirm: "new password 2",
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error)).toEqual({ confirm: "Passwords do not match" });
  });

  it("accepts 6-digit email codes only", () => {
    expect(emailCode.safeParse(" 123456 ").success).toBe(true);
    expect(emailCode.safeParse("12345").success).toBe(false);
    expect(emailCode.safeParse("12345a").success).toBe(false);
  });

  it("accepts recovery codes in any case, with or without the dash", () => {
    expect(recoveryCode.parse(" abcde-fghjk ")).toBe("ABCDEFGHJK");
    expect(recoveryCode.parse("ABCDEFGHJK")).toBe("ABCDEFGHJK");
    expect(recoveryCode.safeParse("ABCDE").success).toBe(false);
    expect(recoveryCode.safeParse("123456").success).toBe(false);
  });
});

describe("companies", () => {
  const good = { name: "  North Air  ", timeZone: "America/Chicago", categories: ["commercial"] };

  it("trims the name and keeps the rest", () => {
    expect(createCompanyInput.parse(good)).toEqual({
      ...good,
      name: "North Air",
      countryCode: "US",
    });
  });

  it("matches the database limits", () => {
    expect(createCompanyInput.safeParse({ ...good, name: " " }).success).toBe(false);
    expect(createCompanyInput.safeParse({ ...good, name: "x".repeat(121) }).success).toBe(false);
    expect(createCompanyInput.safeParse({ ...good, name: "x".repeat(120) }).success).toBe(true);
    expect(createCompanyInput.safeParse({ ...good, categories: [] }).success).toBe(false);
    expect(
      createCompanyInput.safeParse({ ...good, categories: ["commercial", "commercial"] }).success,
    ).toBe(false);
    expect(createCompanyInput.safeParse({ ...good, categories: ["plumbing"] }).success).toBe(false);
  });

  it("allows all four categories at once", () => {
    const all = ["residential_service", "installation", "new_construction_remodel", "commercial"];
    expect(createCompanyInput.safeParse({ ...good, categories: all }).success).toBe(true);
  });

  it("checks time zones", () => {
    expect(isTimeZone("America/Chicago")).toBe(true);
    expect(isTimeZone("UTC")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
    expect(createCompanyInput.safeParse({ ...good, timeZone: "Mars/Olympus" }).success).toBe(false);
  });

  it("turns empty optional profile fields into null and upper-cases the country", () => {
    const parsed = companyProfileInput.parse({
      ...good,
      city: "  ",
      countryCode: "us",
      postalCode: "55802",
    });
    expect(parsed.city).toBeNull();
    expect(parsed.countryCode).toBe("US");
    expect(parsed.postalCode).toBe("55802");
  });
});

describe("new company setup", () => {
  it("takes an optional address and defaults the country to US", () => {
    const parsed = createCompanyInput.parse({
      name: "Delta Comfort",
      timeZone: "America/Denver",
      categories: ["installation"],
      addressLine1: " 12 Main St ",
      city: "",
    });
    expect(parsed.addressLine1).toBe("12 Main St");
    expect(parsed.city).toBeNull();
    expect(parsed.countryCode).toBe("US");
    expect("legalName" in parsed).toBe(false);
  });

  it("rejects a three-letter country", () => {
    const bad = { name: "D", timeZone: "UTC", categories: ["commercial"], countryCode: "USA" };
    expect(createCompanyInput.safeParse(bad).success).toBe(false);
  });
});

describe("team member changes", () => {
  it("needs something to change", () => {
    expect(memberUpdateInput.safeParse({}).success).toBe(false);
    expect(memberUpdateInput.parse({ recordScope: null })).toEqual({ recordScope: null });
  });

  it("needs the role with a custom role", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(memberUpdateInput.safeParse({ customRoleId: id }).success).toBe(false);
    expect(memberUpdateInput.safeParse({ customRoleId: id, role: "technician" }).success).toBe(
      true,
    );
  });

  it("checks permission keys and effects", () => {
    expect(permissionKey.safeParse("time.view_all").success).toBe(true);
    expect(permissionKey.safeParse("ai_manager.manage").success).toBe(true);
    expect(permissionKey.safeParse("Jobs.view").success).toBe(false);
    expect(permissionKey.safeParse("jobs").success).toBe(false);
    expect(memberOverrideInput.safeParse({ effect: "maybe" }).success).toBe(false);
    expect(memberOverrideInput.parse({ effect: null })).toEqual({ effect: null });
  });
});

describe("custom roles", () => {
  const role = {
    name: " Lead tech ",
    basedOn: "technician",
    permissions: ["jobs.view"],
    recordScope: "all",
    limits: { spendMinor: null, refundMinor: 0, discountBp: 500 },
  };
  it("trims the name and takes limits", () => {
    expect(customRoleInput.parse(role).name).toBe("Lead tech");
  });
  it("can't be made from owner or have a blank name", () => {
    expect(customRoleInput.safeParse({ ...role, basedOn: "owner" }).success).toBe(false);
    expect(customRoleInput.safeParse({ ...role, name: "  " }).success).toBe(false);
  });
});

describe("onboarding inputs", () => {
  it("reads postal codes typed in a box", () => {
    expect(postalCodeList.parse("78701, 78702\nk1a 0b1\n78701")).toEqual([
      "78701",
      "78702",
      "K1A 0B1",
    ]);
    expect(postalCodeList.safeParse("<script>").success).toBe(false);
  });

  it("checks the service radius", () => {
    const base = { categories: ["commercial"], servicePostalCodes: [] };
    expect(companyServicesInput.safeParse({ ...base, serviceRadiusMiles: 40 }).success).toBe(true);
    expect(companyServicesInput.safeParse({ ...base, serviceRadiusMiles: 0 }).success).toBe(false);
    expect(companyServicesInput.safeParse({ ...base, serviceRadiusMiles: null }).success).toBe(
      true,
    );
  });

  it("tidies contact details", () => {
    const s = companySettingsInput.parse({
      phone: " (512) 555-0100 ",
      contactEmail: "Office@Example.test",
      website: "northair.example",
      units: "imperial",
    });
    expect(s).toEqual({
      phone: "(512) 555-0100",
      contactEmail: "office@example.test",
      website: "https://northair.example",
      units: "imperial",
    });
    const blank = companySettingsInput.parse({
      phone: "",
      contactEmail: "",
      website: "",
      units: "metric",
    });
    expect(blank).toEqual({ phone: null, contactEmail: null, website: null, units: "metric" });
    expect(
      companySettingsInput.safeParse({
        phone: "call me",
        contactEmail: "",
        website: "",
        units: "metric",
      }).success,
    ).toBe(false);
    expect(
      companySettingsInput.safeParse({
        phone: "",
        contactEmail: "",
        website: "javascript:alert(1)",
        units: "metric",
      }).success,
    ).toBe(false);
  });
});

describe("business settings", () => {
  const ok = {
    hours: [
      { closed: true },
      ...Array.from({ length: 5 }, () => ({ closed: false, open: "08:00", close: "17:00" })),
      { closed: true, open: "09:00" },
    ],
    tax: { label: "Sales tax", defaultRateBp: 825, registration: " ", pricesIncludeTax: false },
    formats: { currency: "USD", dateFormat: "mdy", weekStartsOn: 0 },
  };

  it("accepts a normal week and drops times on closed days", () => {
    const parsed = businessSettingsInput.parse(ok);
    expect(parsed.hours?.[6]).toEqual({ closed: true });
    expect(parsed.tax.registration).toBeNull();
  });

  it("refuses bad hours, rates and currencies", () => {
    const late = {
      ...ok,
      hours: [{ closed: false, open: "17:00", close: "08:00" }, ...ok.hours.slice(1)],
    };
    expect(fieldErrors(businessSettingsInput.safeParse(late).error!)["hours.0.close"]).toBe(
      "Close after you open",
    );
    expect(businessSettingsInput.safeParse({ ...ok, hours: ok.hours.slice(1) }).success).toBe(
      false,
    );
    expect(
      businessSettingsInput.safeParse({ ...ok, tax: { ...ok.tax, defaultRateBp: 10001 } }).success,
    ).toBe(false);
    expect(
      businessSettingsInput.safeParse({ ...ok, formats: { ...ok.formats, currency: "XYZ" } })
        .success,
    ).toBe(false);
    expect(businessSettingsInput.safeParse({ ...ok, hours: null }).success).toBe(true);
  });
});
