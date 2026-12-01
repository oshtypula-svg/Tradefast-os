import { can, grantableCustomRoles, grantableRoles } from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS } from "@tradefast/types";
import { Badge, EmptyState, PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccess, getWorkspace, serverApi } from "../../../lib/workspace";
import { InviteForm } from "../../team/InviteForm";
import { InviteRow } from "../../team/InviteRow";
import { roleOptions } from "../../team/roleOptions";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ removed?: string }>;
}) {
  const { removed } = await searchParams;
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const access = await getAccess(workspace.current.companyId);
  if (!can(access, "team.view")) {
    return (
      <div className="tf-company-page">
        <PageHeader title="Team" />
        <EmptyState
          title="The team list is for managers"
          description="Ask the owner or office manager if you need to see who's on the team."
        />
      </div>
    );
  }
  const api = await serverApi();
  const [team, customRoles] = await Promise.all([
    api.team(workspace.current.companyId),
    api.roles(workspace.current.companyId),
  ]);
  const canInvite = can(access, "team.invite");
  const roles = roleOptions(grantableRoles(access), grantableCustomRoles(access, customRoles));
  const canManage = can(access, "team.manage");
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Team"
        description={`${team.seats.used} of ${team.seats.limit} seats used. Subcontractors don't use a seat.`}
        actions={
          <>
            {can(access, "data.import") && can(access, "team.invite") && (
              <Link href="/imports/new" className="tf-btn tf-btn--secondary">
                Import from a file
              </Link>
            )}
            <Link href="/team/roles" className="tf-btn tf-btn--secondary">
              Roles
            </Link>
          </>
        }
      />
      <div className="tf-security">
        {removed && (
          <p className="tf-auth__message tf-auth__message--notice" role="status">
            Removed from the team. Their records and history stay.
          </p>
        )}
        {canInvite && (
          <Panel title="Invite someone">
            <InviteForm roles={roles} />
          </Panel>
        )}
        <Panel title={`People (${team.members.length})`}>
          <ul className="tf-security__list">
            {team.members.map((m) => (
              <li key={m.membershipId} className="tf-security__row" data-testid="member-row">
                <span>
                  {canManage && m.userId !== workspace.user.id ? (
                    <Link href={`/team/${m.membershipId}`} className="tf-team__name">
                      <strong>{m.displayName || m.email}</strong>
                    </Link>
                  ) : (
                    <strong>{m.displayName || m.email}</strong>
                  )}
                  <br />
                  <span className="tf-security__muted">
                    {m.displayName ? `${m.email} · ` : ""}
                    {m.customRoleName ?? COMPANY_ROLE_LABELS[m.role]}
                  </span>
                </span>
                {m.userId === workspace.user.id ? (
                  <Badge tone="info">You</Badge>
                ) : m.status === "suspended" ? (
                  <Badge tone="warning">Suspended</Badge>
                ) : null}
              </li>
            ))}
          </ul>
        </Panel>
        {team.invites.length > 0 && (
          <Panel title={`Open invites (${team.invites.length})`}>
            <ul className="tf-security__list">
              {team.invites.map((i) => (
                <InviteRow
                  key={i.id}
                  invite={i}
                  canInvite={canInvite}
                  roleName={customRoles.find((c) => c.id === i.customRoleId)?.name}
                />
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
