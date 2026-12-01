import { createAuthFlows } from "@tradefast/api-client";
import type { NextRequest } from "next/server";
import { safeNext, siteUrl } from "../../../lib/env";
import { createSupabaseServerClient } from "../../../lib/supabase/server";

/**
 * Apple and Google send the person back here with a one-time code, which the
 * server swaps for a session. Two-step sign-in, if on, follows as usual.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  if (code) {
    const flows = createAuthFlows(await createSupabaseServerClient(), {
      confirmEmail: `${siteUrl()}/auth/confirm`,
      resetPassword: `${siteUrl()}/auth/confirm`,
    });
    try {
      await flows.exchangeCode(code);
      return seeOther(next);
    } catch {
      // Falls through to the error below.
    }
  }
  return seeOther("/sign-in?error=provider");
}

function seeOther(path: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location: path, "cache-control": "no-store" },
  });
}
