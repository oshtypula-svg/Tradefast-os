import { ApiClientError, type ApiClient } from "@tradefast/api-client";
import { can, grantableCustomRoles, grantableRoles } from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS, type MemberAccess } from "@tradefast/types";
import { Badge, EmptyState, PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAccess, getWorkspace, serverApi } from "../../../../lib/workspace";
import { MemberPermissions } from "../../../team/MemberPermissions";
import { MemberRoleForm } from "../../../team/MemberRoleForm";
import { MemberStatusForm } from "../../../team/MemberStatusForm";
import { roleOptions, roleValue } from "../../../team/roleOptions";

export const metadata: Metadata = { title: "Team member" };

async function loadMember(api: ApiClient, companyId: string, id: string): Promise<MemberAccess> {
  try {
    return await api.member(companyId, id);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "member_not_found") notFound();
    throw error;
  }
}

export default async function MemberPage({
  params,
}: {
  params: Promise<{ membershipId: string }>;
}) {
  const { membershipId } = await params;
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const access = await getAccess(companyId);
  if (!can(access, "team.manage")) {
    return (
      <div className="tf-company-page">
        <PageHeader title="Team member" />
        <EmptyState
          title="Managing the team is for managers"
          description="Ask the owner or general manager to change someone's access."
        />
      </div>
    );
  }
  const api = await serverApi();
  const [member, team, customRoles] = await Promise.all([
    loadMember(api, companyId, membershipId),
    api.team(companyId),
    api.roles(companyId),
  ]);
  const person = team.members.find((m) => m.membershipId === member.membershipId);
  if (!person) notFound();
  const name = person.displayName || person.email;
  const self = person.userId === workspace.user.id;
  const current = roleValue(member.role, member.customRoleId);
  const roles = roleOptions(grantableRoles(access), grantableCustomRoles(access, customRoles));
  if (!roles.some((r) => r.value === current)) {
    roles.unshift({
      value: current,
      label: member.customRoleName ?? COMPANY_ROLE_LABELS[member.role],
      disabled: true,
    });
  }
  // Only owners manage owners; others can't change someone with more access.
  const manageable = !self && (member.role !== "owner" || access.role === "owner");
  return (
    <div className="tf-company-page">
      <p>
        <Link href="/team">← Team</Link>
      </p>
      <PageHeader
        title={name}
        description={`${person.email} · ${member.customRoleName ?? COMPANY_ROLE_LABELS[member.role]}`}
        actions={
          member.status === "suspended" ? <Badge tone="warning">Suspended</Badge> : undefined
        }
      />
      {!manageable ? (
        <EmptyState
          title={self ? "This is you" : "Only owners change owners"}
          description={
            self
              ? "Nobody can change their own role or access. Ask another manager."
              : "An owner has every permission. Another owner can change their role."
          }
        />
      ) : (
        <div className="tf-security">
          <Panel title="Role">
            <MemberRoleForm
              membershipId={member.membershipId}
              role={current}
              recordScope={member.recordScope}
              roleRecordScope={member.roleRecordScope}
              roles={roles}
            />
          </Panel>
          {member.role !== "owner" && (
            <Panel title="Permissions">
              <MemberPermissions
                membershipId={member.membershipId}
                effective={member.permissions}
                overrides={member.overrides}
                mine={access.permissions}
              />
            </Panel>
          )}
          <Panel title="Access">
            <MemberStatusForm
              membershipId={member.membershipId}
              name={name}
              status={member.status}
            />
          </Panel>
        </div>
      )}
    </div>
  );
}
