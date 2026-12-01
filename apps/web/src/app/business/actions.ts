"use server";

import { ApiClientError } from "@tradefast/api-client";
import { businessSettingsInput, fieldErrors } from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getWorkspace, serverApi } from "../../lib/workspace";
import type { FormState } from "../(auth)/actions";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

/** "8.25" → 825 basis points; "" → null; anything else → NaN. */
function percentToBp(typed: string): number | null {
  const t = typed.trim().replace(/%$/, "").trim();
  if (t === "") return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return Number.NaN;
  return Math.round(Number(t) * 100);
}

/** Saves business hours, tax and formats, and stays on the page. */
export async function saveBusinessSettingsAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const [key, value] of form.entries()) if (typeof value === "string") values[key] = value;
  // Unchecked boxes send nothing; record them so the form keeps them off.
  for (let d = 0; d < 7; d++) values[`day${d}-open`] = form.has(`day${d}-open`) ? "on" : "";
  values["pricesIncludeTax"] = form.has("pricesIncludeTax") ? "on" : "";

  const rate = percentToBp(text(form, "taxRate"));
  const parsed = businessSettingsInput.safeParse({
    hours: Array.from({ length: 7 }, (_, d) =>
      form.has(`day${d}-open`)
        ? {
            closed: false,
            open: text(form, `day${d}-from`) || undefined,
            close: text(form, `day${d}-to`) || undefined,
          }
        : { closed: true },
    ),
    tax: {
      label: text(form, "taxLabel"),
      defaultRateBp: Number.isNaN(rate) ? 0.5 : rate,
      registration: text(form, "taxRegistration"),
      pricesIncludeTax: form.has("pricesIncludeTax"),
    },
    formats: {
      currency: text(form, "currency"),
      dateFormat: text(form, "dateFormat"),
      weekStartsOn: text(form, "weekStartsOn") === "1" ? 1 : 0,
    },
  });
  if (!parsed.success || Number.isNaN(rate)) {
    const fields = parsed.success ? {} : fieldErrors(parsed.error);
    if (Number.isNaN(rate)) fields["tax.defaultRateBp"] = "Use a percent like 8.25";
    return { fields, values, error: "Check the highlighted fields." };
  }

  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  try {
    await (await serverApi()).saveBusinessSettings(workspace.current.companyId, parsed.data);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "invalid_input") {
      return { fields: error.fields ?? {}, values, error: "Check the highlighted fields." };
    }
    if (error instanceof ApiClientError && error.code === "not_allowed") {
      return { error: "You don't have permission to change business settings.", values };
    }
    throw error;
  }
  revalidatePath("/settings/business");
  return { notice: "Saved." };
}
