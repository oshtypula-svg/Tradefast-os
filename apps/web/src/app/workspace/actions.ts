"use server";

import { ApiClientError } from "@tradefast/api-client";
import { interfaceModeInput } from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { nextOpenStep, stepPath } from "../../lib/onboarding";
import { getWorkspace, serverApi } from "../../lib/workspace";
import type { FormState } from "../(auth)/actions";

/**
 * Saves the person's own interface mode. "default" goes back to their
 * role's default. From onboarding it also finishes the workspace step.
 */
export async function saveInterfaceModeAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const raw = form.get("mode");
  const typed = typeof raw === "string" ? raw : "";
  const values = { mode: typed };
  const parsed = interfaceModeInput.safeParse({ mode: typed === "default" ? null : typed });
  if (!parsed.success) return { fields: { mode: "Choose a mode" }, values };
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const api = await serverApi();
  try {
    await api.setInterfaceMode(companyId, parsed.data.mode);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "invalid_input") {
      return { fields: { mode: "Choose a mode" }, values };
    }
    throw error;
  }
  revalidatePath("/", "layout");
  if (form.get("from") === "onboarding") {
    let onboarding;
    try {
      onboarding = await api.setOnboardingStep(companyId, "workspace", "done");
    } catch (error) {
      // Saving the mode is what matters; people who can't change the setup
      // just go home.
      if (error instanceof ApiClientError && error.code === "not_allowed") redirect("/");
      throw error;
    }
    redirect(stepPath(nextOpenStep(onboarding, "workspace")));
  }
  return { notice: "Saved. Your workspace now uses this mode.", values };
}
