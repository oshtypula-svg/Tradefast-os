"use server";

import { ApiClientError } from "@tradefast/api-client";
import { importRequestInput, type ImportRequestInput } from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { getWorkspace, serverApi } from "../../lib/workspace";

export type RunImportResult = { id: string } | { error: string };

/**
 * Sends mapped rows to the API, which checks every row again. The request
 * key is made once per import screen, so a double click or retry imports once.
 */
export async function runImportAction(
  input: ImportRequestInput,
  requestKey: string,
): Promise<RunImportResult> {
  const parsed = importRequestInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the file" };
  if (!/^[0-9a-f-]{36}$/i.test(requestKey)) return { error: "Reload the page and try again." };
  const workspace = await getWorkspace();
  if (!workspace?.current) return { error: "Choose a company first." };
  try {
    const run = await (
      await serverApi()
    ).createImport(workspace.current.companyId, parsed.data, requestKey);
    revalidatePath("/imports");
    revalidatePath("/team");
    return { id: run.id };
  } catch (error) {
    if (error instanceof ApiClientError) {
      if (error.code === "not_allowed") return { error: "Your role can't import these." };
      if (error.code === "invalid_input") {
        return { error: Object.values(error.fields ?? {})[0] ?? "Check the file and try again." };
      }
      if (error.code === "network_error" || error.code === "upstream_unavailable") {
        return { error: "We couldn't reach TradeFast. Try again; nothing is imported twice." };
      }
    }
    throw error;
  }
}
