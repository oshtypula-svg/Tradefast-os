import type { EmailOtpType } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { createSupabaseServerClient } from "../../../lib/supabase/server";

const TYPES: readonly EmailOtpType[] = ["email", "recovery", "email_change", "signup", "magiclink"];

/**
 * Landing page for links in TradeFast emails. Verifies the one-time token on
 * the server, which signs the person in, then sends them on.
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return seeOther(type === "recovery" ? "/reset-password" : "/");
  }
  return seeOther("/sign-in?error=link");
}

/**
 * Redirect with a relative Location, so the browser stays on the origin it
 * used (and its session cookie) whatever host name the server sees.
 */
function seeOther(path: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location: path, "cache-control": "no-store" },
  });
}
