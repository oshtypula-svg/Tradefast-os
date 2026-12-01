/**
 * Reading amounts people type. Integer arithmetic only: "12.5" becomes 1250
 * cents without ever being a float. Blank means "no value".
 */

export type Parsed = { ok: true; value: number | null } | { ok: false };

/** "$1,250.5" → 125050 cents. US dollars and cents for now. */
export function parseMoneyToMinor(text: string): Parsed {
  const t = text.trim().replace(/^\$/, "").replaceAll(",", "").trim();
  if (t === "") return { ok: true, value: null };
  const m = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return { ok: false };
  const cents = (m[2] ?? "").padEnd(2, "0");
  return { ok: true, value: Number(m[1]) * 100 + Number(cents) };
}

/** "12.5%" → 1250 basis points. */
export function parsePercentToBp(text: string): Parsed {
  const t = text.trim().replace(/%$/, "").trim();
  if (t === "") return { ok: true, value: null };
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return { ok: false };
  const value = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return value > 10_000 ? { ok: false } : { ok: true, value };
}

/** 125050 → "1250.50"; null → "". For putting a stored amount back in a field. */
export function minorToInput(value: number | null): string {
  if (value === null) return "";
  const whole = Math.trunc(value / 100);
  const cents = String(value % 100).padStart(2, "0");
  return cents === "00" ? String(whole) : `${whole}.${cents}`;
}

/** 1250 → "12.5"; null → "". */
export function bpToInput(value: number | null): string {
  if (value === null) return "";
  const whole = Math.trunc(value / 100);
  const frac = String(value % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}
