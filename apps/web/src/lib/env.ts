import { parseSignInMethods, type ExtraSignInMethod, type Membership } from "@tradefast/types";

/** Public settings. Both values are safe in the browser. */
export function supabaseEnv(): { url: string; publishableKey: string } {
  const url = process.env["NEXT_PUBLIC_SUPABASE_URL"];
  const publishableKey = process.env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !publishableKey) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local (see .env.example).",
    );
  }
  return { url, publishableKey };
}

/**
 * Apple, Google and passkey sign-in are built but off. A server setting (read
 * at run time, not baked into the build) turns them on: AUTH_EXTRA_METHODS,
 * such as "google,passkey". The Auth server must have them on as well.
 */
export function extraSignInMethods(): ExtraSignInMethod[] {
  return parseSignInMethods(process.env["AUTH_EXTRA_METHODS"]);
}

export function siteUrl(): string {
  return (process.env["NEXT_PUBLIC_SITE_URL"] ?? "http://127.0.0.1:3000").replace(/\/$/, "");
}

/** Pages anyone can open without signing in. */
export const PUBLIC_PATHS = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/check-email",
  "/reset-password",
  "/auth/",
  "/styleguide",
];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) =>
    p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Pages anyone can open that also work signed in, so they are fine to return
 * to after signing in: invite links.
 */
export function isOpenPath(pathname: string): boolean {
  return pathname.startsWith("/invite/");
}

/**
 * Remembers an invite link opened on this browser, so a person who signs up
 * from it comes back to it after confirming their email.
 */
export const INVITE_COOKIE = "tf_invite";

/**
 * Where to go after signing in. Only same-site paths are allowed, so a link
 * like /sign-in?next=https://evil.example cannot send people elsewhere.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\"))
    return "/";
  if (isPublicPath(value.split("?")[0] ?? "")) return "/";
  return value;
}

/** Where a two-step page sends the person when done: a path, "security" or "reset". */
export function twoStepDestination(next: string | null | undefined): string {
  return next === "security" ? "/security" : next === "reset" ? "/reset-password" : safeNext(next);
}

/** The TradeFast API, called from the server only. */
export function apiBaseUrl(): string {
  return (process.env["API_BASE_URL"] ?? "http://127.0.0.1:8787").replace(/\/$/, "");
}

/** Picks the remembered company if the person still belongs to it, else the first. */
export function pickCompany(
  memberships: Membership[],
  remembered: string | undefined,
): Membership | null {
  return memberships.find((m) => m.companyId === remembered) ?? memberships[0] ?? null;
}
