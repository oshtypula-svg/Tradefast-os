import { COMPANY_PROFILE_EDITORS, COMPANY_ROLE_LABELS } from "@tradefast/types";
import { PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import "../../(auth)/auth.css";
import { getWorkspace, serverApi } from "../../../lib/workspace";
import { updateCompanyAction } from "../../company/actions";
import { CompanyForm } from "../../company/CompanyForm";

export const metadata: Metadata = { title: "Company profile" };

export default async function CompanyProfilePage() {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const { company, role } = await (await serverApi()).company(workspace.current.companyId);
  const canEdit = (COMPANY_PROFILE_EDITORS as readonly string[]).includes(role);
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Company profile"
        description={
          canEdit
            ? "Your company's name, kinds of work, time zone and address."
            : `You're a ${COMPANY_ROLE_LABELS[role].toLowerCase()} here. Only the owner or general manager can change these details.`
        }
      />
      <Panel title={company.name}>
        <CompanyForm
          action={updateCompanyAction}
          mode="edit"
          company={company}
          readOnly={!canEdit}
        />
      </Panel>
    </div>
  );
}
