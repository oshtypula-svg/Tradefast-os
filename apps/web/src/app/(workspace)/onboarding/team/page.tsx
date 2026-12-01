import { can, grantableCustomRoles, grantableRoles } from "@tradefast/permissions";
import { PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { getAccess, serverApi } from "../../../../lib/workspace";
import { MarkStep, StepNav } from "../../../onboarding/StepNav";
import { InviteForm } from "../../../team/InviteForm";
import { roleOptions } from "../../../team/roleOptions";
import { loadOnboarding } from "../load";

export const metadata: Metadata = { title: "Team · Set up" };

export default async function TeamStep() {
  const { onboarding, companyId } = await loadOnboarding();
  const access = await getAccess(companyId);
  const api = await serverApi();
  const canInvite = can(access, "team.invite");
  const [team, customRoles] = canInvite
    ? await Promise.all([api.team(companyId), api.roles(companyId)])
    : [null, []];
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Invite your team"
        description={
          team
            ? `${team.seats.used} of ${team.seats.limit} seats used. Subcontractors don't use a seat.`
            : undefined
        }
      />
      <div className="tf-onboarding">
        <StepNav onboarding={onboarding} current="team" />
        <Panel title="Invite someone">
          {canInvite ? (
            <InviteForm
              roles={roleOptions(grantableRoles(access), grantableCustomRoles(access, customRoles))}
            />
          ) : (
            <p>Ask the owner to invite people.</p>
          )}
          <p className="tf-security__muted">
            Invites, roles and permissions are all on the <Link href="/team">Team</Link> page too.
          </p>
          <div className="tf-onboarding__actions">
            <MarkStep step="team" status="done" variant="primary">
              Continue
            </MarkStep>
            <MarkStep step="team" status="skipped">
              Skip for now
            </MarkStep>
          </div>
        </Panel>
      </div>
    </div>
  );
}
