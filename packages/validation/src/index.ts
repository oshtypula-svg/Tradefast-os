import { z } from "zod";

/**
 * Shared validation schemas. Phase 00 ships only the primitives every later
 * schema builds on.
 */

/** Money is stored in integer minor units (cents), never floats. */
export const moneyMinorUnits = z.number().int().safe();

/** Every tenant-owned record carries a company id. */
export const companyId = z.uuid();
