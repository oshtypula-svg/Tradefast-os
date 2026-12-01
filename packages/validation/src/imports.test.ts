import { describe, expect, it } from "vitest";
import {
  CsvError,
  IMPORT_SAMPLES,
  checkInviteRows,
  guessMapping,
  importRequestInput,
  mapRows,
  mappingErrors,
  parseCsv,
  resolveRoleName,
  rowErrors,
} from "./index";

const LEAD = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Lead tech",
  basedOn: "technician" as const,
};

describe("CSV reading", () => {
  it("reads quotes, doubled quotes, line breaks in cells and CRLF", () => {
    const t = parseCsv('\uFEFFName,Note\r\n"Pat, Jr.","said ""hi""\nthen left"\r\nSam,ok\r\n\r\n');
    expect(t.headers).toEqual(["Name", "Note"]);
    expect(t.rows).toEqual([
      ["Pat, Jr.", 'said "hi"\nthen left'],
      ["Sam", "ok"],
    ]);
  });

  it("picks semicolons or tabs from the header", () => {
    expect(parseCsv("email;role\na@x.test;Technician").rows).toEqual([["a@x.test", "Technician"]]);
    expect(parseCsv("email\trole\na@x.test\tTechnician").rows).toEqual([
      ["a@x.test", "Technician"],
    ]);
  });

  it("refuses empty files and open quotes", () => {
    expect(() => parseCsv("")).toThrow(CsvError);
    expect(() => parseCsv("\n\n")).toThrow(CsvError);
    expect(() => parseCsv('email\n"a@x.test')).toThrow(/never closed/);
  });

  it("reads the sample file", () => {
    expect(parseCsv(IMPORT_SAMPLES.team_invites).rows).toHaveLength(2);
  });
});

describe("mapping", () => {
  it("matches columns by name and alias", () => {
    expect(guessMapping("team_invites", ["Full name", "E-mail", "Job Title"])).toEqual({
      email: 1,
      role: 2,
    });
    expect(guessMapping("team_invites", ["x", "y"])).toEqual({ email: -1, role: -1 });
  });

  it("asks for required columns and refuses one column twice", () => {
    expect(mappingErrors("team_invites", { email: -1, role: 0 })).toEqual({
      email: "Choose the column with email",
    });
    expect(mappingErrors("team_invites", { email: 0, role: 0 })["role"]).toMatch(/already used/);
    expect(mappingErrors("team_invites", { email: 0, role: 1 })).toEqual({});
  });

  it("maps rows to fields and trims cells", () => {
    const table = parseCsv("role,email\n Technician , a@x.test \nDispatcher");
    expect(mapRows("team_invites", table, { email: 1, role: 0 })).toEqual([
      { email: "a@x.test", role: "Technician" },
      { email: "", role: "Dispatcher" },
    ]);
  });
});

describe("team invite rows", () => {
  it("knows role labels, keys and company roles, never owner", () => {
    expect(resolveRoleName("General manager", [])).toEqual({
      role: "general_manager",
      customRoleId: null,
    });
    expect(resolveRoleName("office_manager", [])?.role).toBe("office_manager");
    expect(resolveRoleName("lead TECH", [LEAD])).toEqual({
      role: "technician",
      customRoleId: LEAD.id,
    });
    expect(resolveRoleName("Owner", [])).toBeNull();
    expect(resolveRoleName("", [])).toBeNull();
  });

  it("finds every problem with its line number", () => {
    const checked = checkInviteRows(
      [
        { email: "A@X.test", role: "Technician" },
        { email: "nope", role: "Technician" },
        { email: "b@x.test", role: "Wizard" },
        { email: "a@x.test", role: "Dispatcher" },
        { email: "c@x.test", role: "" },
      ],
      [],
    );
    expect(checked[0]).toEqual({
      line: 2,
      value: { email: "a@x.test", role: "technician", customRoleId: null },
    });
    expect(rowErrors(checked)).toEqual([
      { line: 3, message: "Enter a valid email address" },
      { line: 4, message: '"Wizard" isn\'t a role here' },
      { line: 5, message: "This email is listed twice" },
      { line: 6, message: "Add a role" },
    ]);
  });

  it("limits what the server is sent", () => {
    const ok = { kind: "team_invites", fileName: "team.csv", rows: [{ email: "a@x.test" }] };
    expect(importRequestInput.safeParse(ok).success).toBe(true);
    expect(importRequestInput.safeParse({ ...ok, kind: "customers" }).success).toBe(false);
    expect(importRequestInput.safeParse({ ...ok, rows: [] }).success).toBe(false);
    expect(
      importRequestInput.safeParse({ ...ok, rows: [{ email: "x".repeat(501) }] }).success,
    ).toBe(false);
  });
});
