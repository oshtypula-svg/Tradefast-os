"use server";

import { AuthFlowError, type TwoStepSetup } from "@tradefast/api-client";
import { emailCode } from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { safeNext } from "../../lib/env";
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

/** Checks an app code; on success this browser's session passes two-step sign-in. */
export async function verifyTwoStepAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = emailCode.safeParse(text(form, "code"));
  if (!parsed.success) return { fields: { code: "Enter the 6-digit code from your app" } };
  try {
    await (await serverAuthFlows()).verifyTwoStep(text(form, "factorId"), parsed.data);
  } catch (error) {
    if (error instanceof AuthFlowError) return { error: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  const next = text(form, "next");
  redirect(
    next === "security" ? "/security" : next === "reset" ? "/reset-password" : safeNext(next),
  );
}

export async function removeTwoStepAction(form: FormData): Promise<void> {
  await (await serverAuthFlows()).removeTwoStep(text(form, "factorId"));
  revalidatePath("/", "layout");
  redirect("/security");
}

/** Signs out one of the person's other devices. */
export async function revokeSessionAction(form: FormData): Promise<void> {
  await (await serverApi()).revokeSession(text(form, "sessionId"));
  revalidatePath("/security");
  redirect("/security");
}
