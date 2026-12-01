import { can } from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS } from "@tradefast/types";
import { ListRow, PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import "../../(auth)/auth.css";
import { getAccess, getPreferences, getWorkspace } from "../../../lib/workspace";
import { InterfaceModeForm } from "../../workspace/InterfaceModeForm";
import { WORKSPACE_TEXT } from "../../workspace/text";

export const metadata: Metadata = { title: "Settings · TradeFast OS" };

export default async function SettingsPage() {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const [access, preferences] = await Promise.all([
    getAccess(companyId),
    getPreferences(companyId),
  ]);
  const text = WORKSPACE_TEXT[preferences.workspace];
  const roleName = access.customRoleName ?? COMPANY_ROLE_LABELS[access.role];
  return (
    <div className="tf-company-page">
      <PageHeader title="Settings" description={`${workspace.current.companyName} · ${roleName}`} />
      <div className="tf-settings">
        <Panel title="Your workspace">
          <p style={{ margin: "0 0 var(--tf-space-4)" }}>
            <strong>{text.name}.</strong> {text.detail} It comes with your role.
          </p>
          <InterfaceModeForm preferences={preferences} />
        </Panel>
        <Panel title="More settings" flush>
          {can(access, "company.edit") && (
            <ListRow
              href="/company"
              title="Company profile"
              subtitle="Name, address and time zone"
            />
          )}
          {can(access, "company.edit") && (
            <ListRow
              href="/onboarding"
              title="Company setup"
              subtitle="Services, service area, contact details and units"
            />
          )}
          <ListRow
            href="/settings/business"
            title="Business settings"
            subtitle="Hours, tax, currency and date format"
          />
          {can(access, "data.import") && (
            <ListRow href="/imports" title="Imports" subtitle="Bring in data from a CSV file" />
          )}
          {can(access, "roles.manage") && (
            <ListRow href="/team/roles" title="Roles" subtitle="Company roles and permissions" />
          )}
          <ListRow
            href="/security"
            title="Security and devices"
            subtitle="Two-step sign-in and signed-in devices"
          />
        </Panel>
      </div>
    </div>
  );
}
