import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { supabaseEnv } from "../env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * The session lives in cookies that the browser cannot read from scripts.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const incoming = await headers();
  const { url, publishableKey } = supabaseEnv();
  // Sign-ins run on this server, so pass on the person's browser name; the
  // devices list shows it ("Safari on iPhone").
  const userAgent = incoming.get("user-agent");
  return createServerClient(url, publishableKey, {
    ...(userAgent ? { global: { headers: { "user-agent": userAgent } } } : {}),
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) {
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: process.env.NODE_ENV === "production",
            });
          }
        } catch {
          // Called from a Server Component, where cookies are read-only. The
          // proxy refreshes the session on the next request instead.
        }
      },
    },
  });
}

export interface SignedInUser {
  id: string;
  email: string;
  displayName: string;
}

/**
 * Returns the signed-in person, checking the access token's signature
 * against the project's public keys (not just reading the cookie).
 */
export async function getSignedInUser(): Promise<SignedInUser | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const claims = data.claims as {
    sub: string;
    email?: string;
    user_metadata?: { display_name?: string };
  };
  return {
    id: claims.sub,
    email: claims.email ?? "",
    displayName: claims.user_metadata?.display_name ?? "",
  };
}
