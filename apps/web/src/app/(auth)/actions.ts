"use server";

import { AuthFlowError, createAuthFlows } from "@tradefast/api-client";
import {
  emailCode,
  fieldErrors,
  newPasswordInput,
  resetPasswordRequestInput,
  signInInput,
  signUpInput,
} from "@tradefast/validation";
import { redirect } from "next/navigation";
import { safeNext, siteUrl } from "../../lib/env";
import { createSupabaseServerClient } from "../../lib/supabase/server";

/** What a form shows after a submit: field errors, a form error, or a notice. */
export interface FormState {
  fields?: Record<string, string>;
  error?: string;
  notice?: string;
  /** Values to put back in the form (never passwords). */
  values?: Record<string, string>;
}

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

async function flows() {
  const supabase = await createSupabaseServerClient();
  return createAuthFlows(supabase, {
    confirmEmail: `${siteUrl()}/auth/confirm`,
    resetPassword: `${siteUrl()}/auth/confirm`,
  });
}

function flowError(error: unknown): string {
  if (error instanceof AuthFlowError) return error.message;
  throw error;
}

export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  const parsed = signInInput.safeParse({ email: values.email, password: text(form, "password") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  let twoStepPending: boolean;
  try {
    const f = await flows();
    await f.signIn(parsed.data);
    const twoStep = await f.twoStepStatus();
    twoStepPending = twoStep.enabled && twoStep.level !== "aal2";
  } catch (error) {
    return { error: flowError(error), values };
  }
  const next = safeNext(text(form, "next"));
  // Ask for the app code here, so the page the person asked for is kept.
  redirect(twoStepPending ? `/two-step?next=${encodeURIComponent(next)}` : next);
}

export async function signUpAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { displayName: text(form, "displayName"), email: text(form, "email") };
  const parsed = signUpInput.safeParse({ ...values, password: text(form, "password") });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  let needsConfirmation: boolean;
  try {
    ({ needsConfirmation } = await (await flows()).signUp(parsed.data));
  } catch (error) {
    return { error: flowError(error), values };
  }
  if (needsConfirmation) redirect(`/check-email?email=${encodeURIComponent(parsed.data.email)}`);
  redirect("/");
}

/** Step 1 of signing in with a code: email the code. */
export async function sendCodeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  const parsed = resetPasswordRequestInput.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  try {
    await (await flows()).sendEmailCode(parsed.data.email);
  } catch (error) {
    return { error: flowError(error), values };
  }
  return {
    values: { email: parsed.data.email, step: "code" },
    notice: `If ${parsed.data.email} has a TradeFast account, we sent it a 6-digit code.`,
  };
}

/** Step 2 of signing in with a code, also used to confirm a new account. */
export async function verifyCodeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email"), step: "code" };
  const email = resetPasswordRequestInput.safeParse({ email: values.email });
  const code = emailCode.safeParse(text(form, "code"));
  if (!email.success || !code.success) {
    return {
      fields: code.success
        ? { email: "Enter a valid email address" }
        : { code: "Enter the 6-digit code" },
      values,
    };
  }
  try {
    await (await flows()).verifyEmailCode(email.data.email, code.data);
  } catch (error) {
    return { error: flowError(error), values };
  }
  redirect(safeNext(text(form, "next")));
}

export async function requestResetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email") };
  const parsed = resetPasswordRequestInput.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  try {
    await (await flows()).requestPasswordReset(parsed.data.email);
  } catch (error) {
    return { error: flowError(error), values };
  }
  // Same answer whether or not the account exists.
  return {
    notice: `If ${parsed.data.email} has a TradeFast account, we sent it a reset link.`,
    values,
  };
}

export async function newPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = newPasswordInput.safeParse({
    password: text(form, "password"),
    confirm: text(form, "confirm"),
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error) };
  try {
    await (await flows()).updatePassword(parsed.data.password);
  } catch (error) {
    return { error: flowError(error) };
  }
  redirect("/");
}

export async function signOutAction(form: FormData): Promise<void> {
  const requested = text(form, "scope");
  const scope = requested === "global" || requested === "others" ? requested : "local";
  try {
    await (await flows()).signOut(scope);
  } catch {
    // Even if the server call fails, the local cookies are cleared.
  }
  // "others" keeps this device signed in.
  redirect(scope === "others" ? "/security" : "/sign-in");
}
