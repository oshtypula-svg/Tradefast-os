"use server";

import { AuthFlowError, createAuthFlows, fetchAuthServerMethods } from "@tradefast/api-client";
import { redirect } from "next/navigation";
import { extraSignInMethods, safeNext, siteUrl, supabaseEnv } from "../../lib/env";
import { createSupabaseServerClient } from "../../lib/supabase/server";

async function flows() {
  return createAuthFlows(await createSupabaseServerClient(), {
    confirmEmail: `${siteUrl()}/auth/confirm`,
    resetPassword: `${siteUrl()}/auth/confirm`,
  });
}

/** True when both this app and the Auth server have the method turned on. */
async function available(method: "apple" | "google" | "passkey"): Promise<boolean> {
  if (!extraSignInMethods().includes(method)) return false;
  const { url, publishableKey } = supabaseEnv();
  return (await fetchAuthServerMethods(url, publishableKey))[method];
}

/** Sends the person to Apple or Google; they come back to /auth/callback. */
export async function providerSignInAction(form: FormData): Promise<void> {
  const provider = form.get("provider");
  const next = safeNext(String(form.get("next") ?? "/"));
  if (provider !== "apple" && provider !== "google") redirect("/sign-in");
  if (!(await available(provider))) redirect("/sign-in?error=provider");
  const callback = `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`;
  let target: string;
  try {
    target = await (await flows()).providerSignInUrl(provider, callback);
  } catch {
    redirect("/sign-in?error=provider");
  }
  redirect(target);
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

async function attempt<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (error instanceof AuthFlowError) return { ok: false, error: error.message };
    throw error;
  }
}

const UNAVAILABLE = "Passkeys aren't available yet. Use your email instead.";

/** First half of a passkey sign-in: options for the browser's prompt. */
export async function startPasskeySignInAction(): Promise<
  Result<{ challengeId: string; options: unknown }>
> {
  if (!(await available("passkey"))) return { ok: false, error: UNAVAILABLE };
  return attempt(async () => (await flows()).startPasskeySignIn());
}

/** Second half: the server checks the passkey and sets the session cookies. */
export async function finishPasskeySignInAction(
  challengeId: string,
  credential: unknown,
): Promise<Result<null>> {
  return attempt(async () => {
    await (await flows()).finishPasskeySignIn(challengeId, credential);
    return null;
  });
}

export async function startPasskeyRegistrationAction(): Promise<
  Result<{ challengeId: string; options: unknown }>
> {
  if (!(await available("passkey"))) return { ok: false, error: UNAVAILABLE };
  return attempt(async () => (await flows()).startPasskeyRegistration());
}

export async function finishPasskeyRegistrationAction(
  challengeId: string,
  credential: unknown,
): Promise<Result<null>> {
  return attempt(async () => {
    await (await flows()).finishPasskeyRegistration(challengeId, credential);
    return null;
  });
}
