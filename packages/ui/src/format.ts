/**
 * Display formatting shared by web and mobile. Money is always integer minor
 * units (cents); these functions only format, they never do arithmetic.
 */

export interface MoneyFormatOptions {
  currency?: string;
  locale?: string;
  /** Show "+" for positive amounts (for changes and variances). */
  signed?: boolean;
}

export function formatMoney(
  minorUnits: number,
  { currency = "USD", locale = "en-US", signed = false }: MoneyFormatOptions = {},
): string {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new Error(`Money must be an integer number of minor units, got ${minorUnits}`);
  }
  const fmt = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    signDisplay: signed ? "exceptZero" : "auto",
  });
  const digits = fmt.resolvedOptions().maximumFractionDigits ?? 2;
  return fmt.format(minorUnits / 10 ** digits);
}

export function formatQuantity(value: number, unit?: string, locale = "en-US"): string {
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value);
  return unit ? `${n} ${unit}` : n;
}

export function formatPercent(ratio: number, locale = "en-US", fractionDigits = 1): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: fractionDigits,
  }).format(ratio);
}

/** Up to two initials for an avatar, e.g. "Maria de la Cruz" -> "MC". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]!.charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1]!.charAt(0) : "";
  return (first + last).toUpperCase();
}

/**
 * A short, human name for a device from its browser or app user agent, such
 * as "Chrome on Windows" or "Safari on iPhone". Unknown agents become
 * "Unknown device".
 */
export function describeDevice(userAgent: string | null | undefined): string {
  const ua = userAgent ?? "";
  if (!ua) return "Unknown device";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /CrOS/.test(ua)
              ? "Chromebook"
              : /Linux/.test(ua)
                ? "Linux"
                : null;
  const app = /Expo|okhttp|CFNetwork|Darwin/.test(ua)
    ? "TradeFast app"
    : /Edg\//.test(ua)
      ? "Edge"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /node|undici|curl/i.test(ua)
              ? "Script"
              : null;
  if (app && os) return `${app} on ${os}`;
  return app ?? os ?? "Unknown device";
}
