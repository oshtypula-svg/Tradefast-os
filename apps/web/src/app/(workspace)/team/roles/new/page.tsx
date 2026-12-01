import { can } from "@tradefast/permissions";
import { EmptyState, PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccess, getWorkspace } from "../../../../../lib/workspace";
import { RoleForm } from "../../../../team/RoleForm";

export const metadata: Metadata = { title: "New role" };

export default async function NewRolePage() {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const access = await getAccess(workspace.current.companyId);
  return (
    <div className="tf-company-page">
      <p>
        <Link href="/team/roles">← Roles</Link>
      </p>
      <PageHeader title="New role" />
      {can(access, "roles.manage") ? (
        <Panel title="Role">
          <RoleForm mine={access.permissions} />
        </Panel>
      ) : (
        <EmptyState
          title="Only owners make roles"
          description="Ask the owner to make the role you need."
        />
      )}
    </div>
  );
}
