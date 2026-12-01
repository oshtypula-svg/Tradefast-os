import { z } from "zod";

/**
 * Shared validation schemas, used on the client for friendly messages and on
 * the server as the real check. Database constraints are the last line.
 */

/** Money is stored in integer minor units (cents), never floats. */
export const moneyMinorUnits = z.number().int().safe();

/** Every tenant-owned record carries a company id. */
export const companyId = z.uuid();

export * from "./auth";
export * from "./company";
export * from "./money";
export * from "./imports";

/** Turns a failed parse into one message per field, for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    out[key] ??= issue.message;
  }
  return out;
}
