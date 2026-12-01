import {
  COMPANY_ROLES,
  COMPANY_ROLE_LABELS,
  IMPORT_KINDS,
  type CompanyRole,
  type ImportKind,
  type ImportRowError,
} from "@tradefast/types";
import { z } from "zod";
import { inviteInput, type InviteInput } from "./company";

/**
 * CSV imports (decision 0019). The same rules run in the browser, for the
 * preview, and on the server, which checks every row again before importing.
 */

/** Largest file the apps read, in bytes. */
export const MAX_IMPORT_BYTES = 1_000_000;

/** Most rows one run imports, by kind. */
export const MAX_IMPORT_ROWS: Record<ImportKind, number> = {
  // Each invite sends an email; a seat plan rarely needs more.
  team_invites: 100,
};

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

export class CsvError extends Error {}

/**
 * Reads CSV text (RFC 4180): quoted cells, doubled quotes, commas and line
 * breaks inside quotes, CRLF or LF. Picks comma, semicolon or tab from the
 * header line. Skips blank lines. The first row is the header.
 */
export function parseCsv(input: string): CsvTable {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const counts = [",", ";", "\t"].map((d) => [d, firstLine.split(d).length - 1] as const);
  const delimiter = counts.reduce((a, b) => (b[1] > a[1] ? b : a))[0];

  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else {
        cell += ch;
      }
      i += 1;
      continue;
    }
    if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
    } else {
      cell += ch;
    }
    i += 1;
  }
  if (quoted) throw new CsvError("A quoted cell is never closed. Check the file's quotes.");
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    records.push(row);
  }
  const nonBlank = records.filter((r) => r.some((c) => c.trim() !== ""));
  const [header, ...rows] = nonBlank;
  if (!header) throw new CsvError("The file is empty.");
  const headers = header.map((h) => h.trim());
  if (headers.every((h) => h === "")) throw new CsvError("The first row needs column names.");
  return { headers, rows };
}

export interface ImportField {
  key: string;
  label: string;
  required: boolean;
  hint: string;
  /** Header names that map to this field automatically, lower case. */
  aliases: readonly string[];
}

export const IMPORT_FIELDS: Record<ImportKind, readonly ImportField[]> = {
  team_invites: [
    {
      key: "email",
      label: "Email",
      required: true,
      hint: "Where the invite is sent.",
      aliases: ["email", "e-mail", "email address", "work email"],
    },
    {
      key: "role",
      label: "Role",
      required: true,
      hint: "A role name such as Technician, or one of your company roles.",
      aliases: ["role", "job", "job title", "position", "title"],
    },
  ],
};

/** A sample file people can download and fill in. */
export const IMPORT_SAMPLES: Record<ImportKind, string> = {
  team_invites: "email,role\njordan@example.com,Technician\nsam@example.com,Dispatcher\n",
};

/** Column index for each field, or -1 when the file has no column for it. */
export type ImportMapping = Record<string, number>;

const normalise = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, " ");

/** Matches columns to fields by name, so most files need no mapping. */
export function guessMapping(kind: ImportKind, headers: readonly string[]): ImportMapping {
  const names = headers.map(normalise);
  const mapping: ImportMapping = {};
  for (const field of IMPORT_FIELDS[kind]) {
    mapping[field.key] = names.findIndex(
      (n) => n === normalise(field.label) || field.aliases.includes(n),
    );
  }
  return mapping;
}

/** Problems with the mapping itself, by field key. */
export function mappingErrors(kind: ImportKind, mapping: ImportMapping): Record<string, string> {
  const out: Record<string, string> = {};
  const used = new Map<number, string>();
  for (const field of IMPORT_FIELDS[kind]) {
    const column = mapping[field.key] ?? -1;
    if (column < 0) {
      if (field.required) out[field.key] = `Choose the column with ${field.label.toLowerCase()}`;
      continue;
    }
    const other = used.get(column);
    if (other) out[field.key] = `That column is already used for ${other.toLowerCase()}`;
    used.set(column, field.label);
  }
  return out;
}

/** Applies the mapping: one object of field values per row. */
export function mapRows(
  kind: ImportKind,
  table: CsvTable,
  mapping: ImportMapping,
): Record<string, string>[] {
  return table.rows.map((row) => {
    const out: Record<string, string> = {};
    for (const field of IMPORT_FIELDS[kind]) {
      const column = mapping[field.key] ?? -1;
      out[field.key] = column >= 0 ? (row[column] ?? "").trim() : "";
    }
    return out;
  });
}

/** What the server is sent: rows already mapped to fields, never the raw file. */
export const importRequestInput = z.object({
  kind: z.enum(IMPORT_KINDS),
  fileName: z.string().trim().min(1, "Name the file").max(200, "Use a shorter file name"),
  rows: z
    .array(z.record(z.string().max(40), z.string().max(500, "A cell is too long")))
    .min(1, "The file has no rows to import")
    .max(1000, "Import 1,000 rows or fewer at a time"),
});
export type ImportRequestInput = z.infer<typeof importRequestInput>;

/** A company role a row can name: built-in roles by label or key, custom roles by name. */
export interface RoleChoiceSource {
  id: string;
  name: string;
  basedOn: CompanyRole;
}

/** Finds the role a cell names. Owner can't be given by import. */
export function resolveRoleName(
  value: string,
  customRoles: readonly RoleChoiceSource[],
): { role: CompanyRole; customRoleId: string | null } | null {
  const v = normalise(value);
  if (!v) return null;
  const custom = customRoles.find((r) => normalise(r.name) === v);
  if (custom) return { role: custom.basedOn, customRoleId: custom.id };
  const builtIn = COMPANY_ROLES.find(
    (r) => r !== "owner" && (normalise(r) === v || normalise(COMPANY_ROLE_LABELS[r]) === v),
  );
  return builtIn ? { role: builtIn, customRoleId: null } : null;
}

export type CheckedRow<T> = { line: number; value: T } | { line: number; error: string };

/**
 * Checks every row of a team invite import: a valid email, a role that
 * exists (never owner), and no email listed twice. Line numbers count the
 * header as line 1.
 */
export function checkInviteRows(
  rows: readonly Record<string, string>[],
  customRoles: readonly RoleChoiceSource[],
): CheckedRow<InviteInput>[] {
  const seen = new Set<string>();
  return rows.map((row, i) => {
    const line = i + 2;
    const role = resolveRoleName(row["role"] ?? "", customRoles);
    if (!role) {
      const typed = (row["role"] ?? "").trim();
      return {
        line,
        error: typed ? `"${typed.slice(0, 40)}" isn't a role here` : "Add a role",
      };
    }
    const parsed = inviteInput.safeParse({ email: row["email"] ?? "", ...role });
    if (!parsed.success)
      return { line, error: parsed.error.issues[0]?.message ?? "Check this row" };
    if (seen.has(parsed.data.email)) return { line, error: "This email is listed twice" };
    seen.add(parsed.data.email);
    return { line, value: parsed.data };
  });
}

/** Row errors from checked rows, for the preview and the run's record. */
export function rowErrors<T>(checked: readonly CheckedRow<T>[]): ImportRowError[] {
  return checked.flatMap((c) => ("error" in c ? [{ line: c.line, message: c.error }] : []));
}

/** What checking rows may need from the company, by kind. */
export interface ImportContext {
  customRoles: readonly RoleChoiceSource[];
}

/** Checks rows for any kind; new kinds add their checker here. */
export function checkImportRows(
  kind: ImportKind,
  rows: readonly Record<string, string>[],
  context: ImportContext,
): CheckedRow<unknown>[] {
  switch (kind) {
    case "team_invites":
      return checkInviteRows(rows, context.customRoles);
  }
}
