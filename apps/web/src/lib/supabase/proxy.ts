import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE, isOpenPath, isPublicPath, supabaseEnv } from "../env";

/**
 * Runs before every page: refreshes the session cookies when the access token
 * is about to expire, and sends signed-out visitors to the sign-in page.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = supabaseEnv();
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) {
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
          });
        }
      },
    },
  });

  // getClaims verifies the token and refreshes it when needed. Do not run
  // other code between creating the client and this call.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  // Remember an invite link, to come back to it after signing up.
  if (isOpenPath(pathname)) {
    const token = pathname.slice("/invite/".length);
    if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
      response.cookies.set(INVITE_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    return response;
  }
  if (!signedIn && !isPublicPath(pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = "/sign-in";
    target.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return copyCookies(response, NextResponse.redirect(target));
  }
  if (signedIn && (pathname === "/sign-in" || pathname === "/sign-up")) {
    const target = request.nextUrl.clone();
    target.pathname = "/";
    target.search = "";
    return copyCookies(response, NextResponse.redirect(target));
  }
  return response;
}

function copyCookies(from: NextResponse, to: NextResponse): NextResponse {
  for (const cookie of from.cookies.getAll()) to.cookies.set(cookie);
  return to;
}
