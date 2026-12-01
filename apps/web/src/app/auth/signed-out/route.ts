import { createSupabaseServerClient } from "../../../lib/supabase/server";

/**
 * Clears this browser's session cookies when the server says the session is
 * over (signed out from another device, or expired), then shows sign-in.
 * Pages cannot clear cookies themselves, so they send people here.
 */
export async function GET() {
  const supabase = await createSupabaseServerClient();
  // The session is already gone on the server; this removes the cookies.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  return new Response(null, {
    status: 303,
    headers: { location: "/sign-in?error=session", "cache-control": "no-store" },
  });
}
