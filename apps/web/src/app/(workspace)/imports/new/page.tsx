import { can } from "@tradefast/permissions";
import { EmptyState, PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "../../../(auth)/auth.css";
import { getAccess, getWorkspace, serverApi } from "../../../../lib/workspace";
import { ImportWizard } from "../../../imports/ImportWizard";

export const metadata: Metadata = { title: "Import team invites · TradeFast OS" };

export default async function NewImportPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const access = await getAccess(companyId);
  if (!can(access, "data.import") || !can(access, "team.invite")) {
    return (
      <div className="tf-company-page">
        <PageHeader title="Import team invites" />
        <EmptyState
          title="Importing invites isn't part of your role"
          description="Ask an owner or office manager to import your team."
        />
      </div>
    );
  }
  const roles = await (await serverApi()).roles(companyId);
  return (
    <div className="tf-company-page">
      <p>
        <Link href={from === "onboarding" ? "/onboarding/import" : "/imports"}>← Back</Link>
      </p>
      <PageHeader
        title="Import team invites"
        description="Everyone in the file gets an email invite with the role you list. Seats are counted as usual."
      />
      <Panel title="From a CSV file">
        <ImportWizard
          kind="team_invites"
          customRoles={roles.map((r) => ({ id: r.id, name: r.name, basedOn: r.basedOn }))}
          {...(from === "onboarding" ? { returnTo: "onboarding" } : {})}
        />
      </Panel>
    </div>
  );
}
