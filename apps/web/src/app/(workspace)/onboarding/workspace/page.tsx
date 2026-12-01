import { PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import "../../../(auth)/auth.css";
import { getPreferences } from "../../../../lib/workspace";
import { MarkStep, StepNav } from "../../../onboarding/StepNav";
import { InterfaceModeForm } from "../../../workspace/InterfaceModeForm";
import { WORKSPACE_TEXT } from "../../../workspace/text";
import { loadOnboarding } from "../load";

export const metadata: Metadata = { title: "Your workspace · Set up" };

export default async function WorkspaceStep() {
  const { onboarding, companyId } = await loadOnboarding();
  const preferences = await getPreferences(companyId);
  const text = WORKSPACE_TEXT[preferences.workspace];
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Your workspace"
        description="Choose how much TradeFast shows you. Everyone on your team can choose their own."
      />
      <div className="tf-onboarding">
        <StepNav onboarding={onboarding} current="workspace" />
        <Panel title={text.name}>
          <p style={{ margin: "0 0 var(--tf-space-4)" }}>
            {text.detail} Office staff get the office workspace and field roles the field workspace,
            starting in Simple mode.
          </p>
          <InterfaceModeForm
            preferences={preferences}
            from="onboarding"
            submitLabel="Save and continue"
          />
          <div className="tf-onboarding__actions">
            <MarkStep step="workspace" status="skipped">
              Skip for now
            </MarkStep>
          </div>
        </Panel>
      </div>
    </div>
  );
}
