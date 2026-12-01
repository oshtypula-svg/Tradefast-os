import { can } from "@tradefast/permissions";
import type { Onboarding } from "@tradefast/types";
import { redirect } from "next/navigation";
import { getAccess, getWorkspace, serverApi } from "../../../lib/workspace";

/** Onboarding for the company in use; people who can't change it go home. */
export async function loadOnboarding(): Promise<{ onboarding: Onboarding; companyId: string }> {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const access = await getAccess(companyId);
  if (!can(access, "company.edit")) redirect("/");
  return { onboarding: await (await serverApi()).onboarding(companyId), companyId };
}
