import { can } from "@tradefast/permissions";
import { PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import "../../../(auth)/auth.css";
import { getAccess, getWorkspace, serverApi } from "../../../../lib/workspace";
import { BusinessSettingsForm } from "../../../business/BusinessSettingsForm";

export const metadata: Metadata = { title: "Business settings · TradeFast OS" };

export default async function BusinessSettingsPage() {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const [access, settings] = await Promise.all([
    getAccess(companyId),
    (await serverApi()).businessSettings(companyId),
  ]);
  const canEdit = can(access, "company.edit");
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Business settings"
        description={
          canEdit
            ? "Hours, tax and how money and dates are shown."
            : "Only people who can edit the company can change these."
        }
      />
      <div className="tf-settings">
        <Panel title="Hours, tax and formats">
          <BusinessSettingsForm settings={settings} readOnly={!canEdit} />
        </Panel>
      </div>
    </div>
  );
}
