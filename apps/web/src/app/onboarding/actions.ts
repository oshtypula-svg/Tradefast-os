"use server";

import { ApiClientError } from "@tradefast/api-client";
import { ONBOARDING_STEPS, type OnboardingStep } from "@tradefast/types";
import {
  companyServicesInput,
  companySettingsInput,
  fieldErrors,
  postalCodeList,
} from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { nextOpenStep, stepPath } from "../../lib/onboarding";
import { getWorkspace, serverApi } from "../../lib/workspace";
import type { FormState } from "../(auth)/actions";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

async function currentCompanyId(): Promise<string> {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  return workspace.current.companyId;
}

function refused(error: unknown, values: Record<string, string>): FormState {
  if (error instanceof ApiClientError) {
    if (error.code === "invalid_input") return { fields: error.fields ?? {}, values };
    if (error.code === "not_allowed") {
      return { error: "You don't have permission to change the company setup.", values };
    }
  }
  throw error;
}

/** Saves the kinds of work and service area, then goes to the next step. */
export async function saveServicesAction(_prev: FormState, form: FormData): Promise<FormState> {
  const categories = form.getAll("categories").filter((v): v is string => typeof v === "string");
  const values = {
    categories: categories.join(","),
    radius: text(form, "radius"),
    postalCodes: text(form, "postalCodes"),
  };
  const codes = postalCodeList.safeParse(values.postalCodes);
  const typed = values.radius.trim();
  // Anything but whole digits fails the schema's "whole miles" check.
  const radius = typed === "" ? null : /^\d{1,4}$/.test(typed) ? Number(typed) : 0.5;
  const parsed = companyServicesInput.safeParse({
    categories,
    serviceRadiusMiles: radius,
    servicePostalCodes: codes.success ? codes.data : [],
  });
  if (!parsed.success || !codes.success) {
    const fields = parsed.success ? {} : fieldErrors(parsed.error);
    if (fields["serviceRadiusMiles"]) fields["radius"] = fields["serviceRadiusMiles"];
    if (!codes.success) fields["postalCodes"] = codes.error.issues[0]?.message ?? "Check the codes";
    return { fields, values };
  }
  let onboarding;
  try {
    onboarding = await (await serverApi()).saveServices(await currentCompanyId(), parsed.data);
  } catch (error) {
    return refused(error, values);
  }
  revalidatePath("/", "layout");
  redirect(stepPath(nextOpenStep(onboarding, "services")));
}

/** Saves contact details and units, then goes to the next step. */
export async function saveSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = {
    phone: text(form, "phone"),
    contactEmail: text(form, "contactEmail"),
    website: text(form, "website"),
    units: text(form, "units"),
  };
  const parsed = companySettingsInput.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  let onboarding;
  try {
    onboarding = await (await serverApi()).saveSettings(await currentCompanyId(), parsed.data);
  } catch (error) {
    return refused(error, values);
  }
  revalidatePath("/", "layout");
  redirect(stepPath(nextOpenStep(onboarding, "settings")));
}

/** Done or skip on a step that has nothing to save (team), or skip any step. */
export async function markStepAction(form: FormData): Promise<void> {
  const step = text(form, "step") as OnboardingStep;
  const status = text(form, "status");
  if (!ONBOARDING_STEPS.includes(step) || step === "company") redirect("/onboarding");
  const onboarding = await (
    await serverApi()
  ).setOnboardingStep(
    await currentCompanyId(),
    step,
    status === "done" ? "done" : status === "skipped" ? "skipped" : null,
  );
  revalidatePath("/", "layout");
  redirect(status === "" ? stepPath(step) : stepPath(nextOpenStep(onboarding, step)));
}
