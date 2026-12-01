"use server";

import { ApiClientError } from "@tradefast/api-client";
import { companyProfileInput, createCompanyInput, fieldErrors } from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getWorkspace, rememberCompany, serverApi } from "../../lib/workspace";
import type { FormState } from "../(auth)/actions";

const TEXT_FIELDS = [
  "name",
  "legalName",
  "timeZone",
  "addressLine1",
  "addressLine2",
  "city",
  "region",
  "postalCode",
  "countryCode",
] as const;

function readCompanyForm(form: FormData) {
  const values: Record<string, string> = {};
  for (const key of TEXT_FIELDS) {
    const value = form.get(key);
    values[key] = typeof value === "string" ? value : "";
  }
  const categories = form.getAll("categories").filter((v): v is string => typeof v === "string");
  values["categories"] = categories.join(",");
  const raw: Record<string, string | string[]> = { ...values, categories };
  return { values, raw };
}

function apiError(error: unknown, values: Record<string, string>): FormState {
  if (error instanceof ApiClientError) {
    if (error.code === "invalid_input") return { fields: error.fields, values };
    if (error.code === "not_allowed") {
      return {
        error: "You don't have permission to change the company profile.",
        values,
      };
    }
    if (error.code === "network_error" || error.code === "upstream_unavailable") {
      return {
        error: "We couldn't reach TradeFast. Check your connection and try again.",
        values,
      };
    }
    if (error.status === 401) redirect("/sign-in");
  }
  throw error;
}

export async function createCompanyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { values, raw } = readCompanyForm(form);
  const parsed = createCompanyInput.safeParse({
    ...raw,
    countryCode: values["countryCode"] || "US",
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  // Rendered once with the form, so a resubmit after a timeout is the same request.
  const requestKey = form.get("requestKey");
  if (typeof requestKey !== "string" || !requestKey) {
    return { error: "Reload the page and try again.", values };
  }
  let companyId: string;
  try {
    companyId = (await (await serverApi()).createCompany(parsed.data, requestKey)).company.id;
  } catch (error) {
    return apiError(error, values);
  }
  await rememberCompany(companyId);
  // Owners pass two-step sign-in setup first; the dashboard links back here.
  redirect("/onboarding");
}

export async function updateCompanyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { values, raw } = readCompanyForm(form);
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const parsed = companyProfileInput.safeParse(raw);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  try {
    await (await serverApi()).updateCompany(workspace.current.companyId, parsed.data);
  } catch (error) {
    return apiError(error, values);
  }
  revalidatePath("/", "layout");
  return { notice: "Company profile saved.", values };
}

/** Switches the company in use, if the person belongs to it. */
export async function switchCompanyAction(form: FormData): Promise<void> {
  const companyId = form.get("companyId");
  const workspace = await getWorkspace();
  if (!workspace) redirect("/sign-in");
  const target = workspace.memberships.find((m) => m.companyId === companyId);
  if (target) await rememberCompany(target.companyId);
  redirect("/");
}
