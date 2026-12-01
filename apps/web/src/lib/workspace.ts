import {
  ApiClientError,
  createApiClient,
  createAuthFlows,
  type ApiClient,
  type TwoStepStatus,
} from "@tradefast/api-client";
import type { EffectivePermissions } from "@tradefast/permissions";
import type { Membership, WorkspacePreferences } from "@tradefast/types";
import { cookies } from "next/headers";
import { cache } from "react";
import { apiBaseUrl, pickCompany, siteUrl } from "./env";
import { createSupabaseServerClient, getSignedInUser, type SignedInUser } from "./supabase/server";

/**
 * Remembers which company the person last chose on this browser. It is only a
 * preference: the API checks membership on every request.
 */
export const COMPANY_COOKIE = "tf_company";

/** API client that acts as the signed-in person, for server code. */
export async function serverApi(): Promise<ApiClient> {
  const supabase = await createSupabaseServerClient();
  return createApiClient({
    baseUrl: apiBaseUrl(),
    getAccessToken: async () =>
      (await supabase.auth.getSession()).data.session?.access_token ?? null,
  });
}

/** Sign-in flows acting on this request's session cookies. */
export async function serverAuthFlows() {
  const supabase = await createSupabaseServerClient();
  return createAuthFlows(supabase, {
    confirmEmail: `${siteUrl()}/auth/confirm`,
    resetPassword: `${siteUrl()}/auth/confirm`,
  });
}

/** Two-step sign-in state for this request's session. */
export const getTwoStep = cache(async (): Promise<TwoStepStatus> =>
  (await serverAuthFlows()).twoStepStatus(),
);

export interface Workspace {
  user: SignedInUser;
  memberships: Membership[];
  /** The company in use, or null when the person belongs to none yet. */
  current: Membership | null;
}

/** The signed-in person and their companies, once per request. */
export const getWorkspace = cache(async (): Promise<Workspace | null> => {
  const user = await getSignedInUser();
  if (!user) return null;
  const api = await serverApi();
  let memberships: Membership[];
  try {
    memberships = (await api.me()).memberships;
  } catch (error) {
    // A signed-out device (or expired session) is treated as signed out.
    if (error instanceof ApiClientError && error.status === 401) return null;
    throw error;
  }
  const remembered = (await cookies()).get(COMPANY_COOKIE)?.value;
  return { user, memberships, current: pickCompany(memberships, remembered) };
});

export async function rememberCompany(companyId: string): Promise<void> {
  (await cookies()).set(COMPANY_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/**
 * What the person may do in the company in use, once per request. Call it
 * only after two-step sign-in where the role needs it (the API refuses
 * otherwise).
 */
export const getAccess = cache(async (companyId: string): Promise<EffectivePermissions> =>
  (await serverApi()).permissions(companyId),
);

/** The person's workspace and interface mode in the company in use, once per request. */
export const getPreferences = cache(async (companyId: string): Promise<WorkspacePreferences> =>
  (await serverApi()).workspace(companyId),
);
