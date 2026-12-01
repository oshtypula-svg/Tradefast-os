import { can, PERMISSIONS, RECORD_SCOPE_LABELS } from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS } from "@tradefast/types";
import { EmptyState, PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccess, getWorkspace, serverApi } from "../../../../lib/workspace";

export const metadata: Metadata = { title: "Roles" };

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; deleted?: string }>;
}) {
  const { saved, deleted } = await searchParams;
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const access = await getAccess(workspace.current.companyId);
  if (!can(access, "team.view")) {
    return (
      <div className="tf-company-page">
        <PageHeader title="Roles" />
        <EmptyState
          title="Roles are for managers"
          description="Ask the owner if you need to know what a role can do."
        />
      </div>
    );
  }
  const roles = await (await serverApi()).roles(workspace.current.companyId);
  const canManage = can(access, "roles.manage");
  return (
    <div className="tf-company-page">
      <p>
        <Link href="/team">← Team</Link>
      </p>
      <PageHeader
        title="Roles"
        description="Your company's own roles, each made from a built-in role. Changing a role changes everyone who has it."
        actions={
          canManage ? (
            <Link href="/team/roles/new" className="tf-btn tf-btn--primary">
              New role
            </Link>
          ) : undefined
        }
      />
      <div className="tf-security">
        {saved && (
          <p className="tf-auth__message tf-auth__message--notice" role="status">
            Saved {saved}.
          </p>
        )}
        {deleted && (
          <p className="tf-auth__message tf-auth__message--notice" role="status">
            Role deleted. People who had it keep their built-in role.
          </p>
        )}
        {roles.length === 0 ? (
          <EmptyState
            title="No custom roles yet"
            description={
              canManage
                ? "Make one when a built-in role doesn't fit, like a lead technician who can also send invoices."
                : "The owner can make roles that fit your company."
            }
          />
        ) : (
          <Panel title={`Custom roles (${roles.length})`}>
            <ul className="tf-security__list">
              {roles.map((r) => (
                <li key={r.id} className="tf-security__row" data-testid="role-row">
                  <span>
                    {canManage ? (
                      <Link href={`/team/roles/${r.id}`} className="tf-team__name">
                        <strong>{r.name}</strong>
                      </Link>
                    ) : (
                      <strong>{r.name}</strong>
                    )}
                    <br />
                    <span className="tf-security__muted">
                      From {COMPANY_ROLE_LABELS[r.basedOn]} · {r.permissions.length} of{" "}
                      {PERMISSIONS.length} permissions · {RECORD_SCOPE_LABELS[r.recordScope]}
                    </span>
                  </span>
                  <span className="tf-security__muted">
                    {r.memberCount === 1 ? "1 person" : `${r.memberCount} people`}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
