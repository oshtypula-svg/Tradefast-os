import { can } from "@tradefast/permissions";
import { EmptyState, PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAccess, getWorkspace, serverApi } from "../../../../../lib/workspace";
import { DeleteRole, RoleForm } from "../../../../team/RoleForm";

export const metadata: Metadata = { title: "Role" };

export default async function RolePage({ params }: { params: Promise<{ roleId: string }> }) {
  const { roleId } = await params;
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const access = await getAccess(workspace.current.companyId);
  if (!can(access, "roles.manage")) {
    return (
      <div className="tf-company-page">
        <PageHeader title="Role" />
        <EmptyState
          title="Only owners change roles"
          description="Ask the owner to change this role."
        />
      </div>
    );
  }
  const role = (await (await serverApi()).roles(workspace.current.companyId)).find(
    (r) => r.id === roleId,
  );
  if (!role) notFound();
  return (
    <div className="tf-company-page">
      <p>
        <Link href="/team/roles">← Roles</Link>
      </p>
      <PageHeader
        title={role.name}
        description={`${role.memberCount === 1 ? "1 person has" : `${role.memberCount} people have`} this role. Changes apply to them at once.`}
      />
      <div className="tf-security">
        <Panel title="Role">
          <RoleForm role={role} mine={access.permissions} memberCount={role.memberCount} />
        </Panel>
        <Panel title="Delete">
          <DeleteRole role={role} memberCount={role.memberCount} />
        </Panel>
      </div>
    </div>
  );
}
