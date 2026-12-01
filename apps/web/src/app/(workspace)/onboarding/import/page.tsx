import { can } from "@tradefast/permissions";
import { PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { getAccess } from "../../../../lib/workspace";
import { MarkStep, StepNav } from "../../../onboarding/StepNav";
import { loadOnboarding } from "../load";

export const metadata: Metadata = { title: "Bring in your data · Set up" };

export default async function ImportStep() {
  const { onboarding, companyId } = await loadOnboarding();
  const access = await getAccess(companyId);
  const canImport = can(access, "data.import") && can(access, "team.invite");
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Bring in your data"
        description="Start from a spreadsheet instead of typing everything in."
      />
      <div className="tf-onboarding">
        <StepNav onboarding={onboarding} current="import" />
        <Panel title="Import from a CSV file">
          <p style={{ marginTop: 0 }}>
            Save a spreadsheet as CSV, match its columns, check the rows, then import. Your team can
            come in now; customers, equipment and your pricebook join as those areas are built.
          </p>
          {canImport ? (
            <p>
              <Link href="/imports/new?from=onboarding" className="tf-btn tf-btn--secondary">
                Import team invites
              </Link>
            </p>
          ) : (
            <p className="tf-security__muted">Ask the owner or an office manager to import data.</p>
          )}
          <div className="tf-onboarding__actions">
            <MarkStep step="import" status="done" variant="primary">
              Continue
            </MarkStep>
            <MarkStep step="import" status="skipped">
              Skip for now
            </MarkStep>
          </div>
        </Panel>
      </div>
    </div>
  );
}
