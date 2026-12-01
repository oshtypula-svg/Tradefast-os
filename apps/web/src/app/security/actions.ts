"use server";

import { ApiClientError, AuthFlowError, type TwoStepSetup } from "@tradefast/api-client";
import { emailCode, recoveryCode } from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { twoStepDestination } from "../../lib/env";
import { serverApi, serverAuthFlows } from "../../lib/workspace";
import type { FormState } from "../(auth)/actions";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

/** Starts adding an authenticator app; the page shows the QR code and key. */
export async function startTwoStepAction(): Promise<TwoStepSetup | { error: string }> {
  try {
    return await (await serverAuthFlows()).startTwoStepSetup();
  } catch (error) {
    if (error instanceof AuthFlowError) return { error: error.message };
    throw error;
  }
}

/**
 * Checks an app code; on success this browser's session passes two-step
 * sign-in. Without a factorId the code may come from any of the person's apps.
 * After turning two-step sign-in on for the first time, recovery codes follow.
 */
export async function verifyTwoStepAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = emailCode.safeParse(text(form, "code"));
  if (!parsed.success) return { fields: { code: "Enter the 6-digit code from your app" } };
  const flows = await serverAuthFlows();
  const factorId = text(form, "factorId");
  try {
    if (factorId) await flows.verifyTwoStep(factorId, parsed.data);
    else await flows.verifyAnyTwoStep(parsed.data);
  } catch (error) {
    if (error instanceof AuthFlowError) return { error: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  const next = text(form, "next");
  if (text(form, "firstApp") === "1") {
    redirect(`/two-step/codes?next=${encodeURIComponent(next)}`);
  }
  redirect(twoStepDestination(next));
}

/** Replaces the person's recovery codes; the page shows them once. */
export async function createRecoveryCodesAction(): Promise<
  { codes: string[] } | { error: string }
> {
  try {
    return { codes: await (await serverApi()).createRecoveryCodes() };
  } catch (error) {
    if (error instanceof ApiClientError) {
      return { error: "Can't make recovery codes right now. Try again." };
    }
    throw error;
  }
}

/**
 * Lost authenticator app: a right recovery code removes the account's apps.
 * People who need two-step sign-in then set up a new app straight away.
 */
export async function redeemRecoveryCodeAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = recoveryCode.safeParse(text(form, "code"));
  if (!parsed.success) return { fields: { code: "Enter a 10-character recovery code" } };
  try {
    await (await serverApi()).useRecoveryCode(parsed.data);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "invalid_input") {
      return { fields: { code: "That code is wrong or already used." } };
    }
    if (error instanceof ApiClientError && error.code === "rate_limited") {
      return { error: "Too many wrong codes. Wait 15 minutes and try again." };
    }
    if (error instanceof ApiClientError) return { error: "Something went wrong. Try again." };
    throw error;
  }
  // The token still lists the removed apps until it is refreshed.
  await (await serverAuthFlows()).refreshSession();
  revalidatePath("/", "layout");
  redirect(`/two-step?recovered=1&next=${encodeURIComponent(text(form, "next"))}`);
}

export async function removeTwoStepAction(form: FormData): Promise<void> {
  await (await serverAuthFlows()).removeTwoStep(text(form, "factorId"));
  revalidatePath("/", "layout");
  redirect("/security");
}

export async function removePasskeyAction(form: FormData): Promise<void> {
  await (await serverAuthFlows()).removePasskey(text(form, "passkeyId"));
  revalidatePath("/security");
  redirect("/security");
}

/** Signs out one of the person's other devices. */
export async function revokeSessionAction(form: FormData): Promise<void> {
  await (await serverApi()).revokeSession(text(form, "sessionId"));
  revalidatePath("/security");
  redirect("/security");
}
