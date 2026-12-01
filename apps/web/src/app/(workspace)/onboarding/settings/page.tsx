import { PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import { MarkStep, StepNav } from "../../../onboarding/StepNav";
import { SettingsForm } from "../../../onboarding/SettingsForm";
import { loadOnboarding } from "../load";

export const metadata: Metadata = { title: "Contact details · Set up" };

export default async function SettingsStep() {
  const { onboarding } = await loadOnboarding();
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Contact details and units"
        description="How customers reach you, and how TradeFast measures."
      />
      <div className="tf-onboarding">
        <StepNav onboarding={onboarding} current="settings" />
        <Panel title="Settings">
          <SettingsForm settings={onboarding.settings} />
          <div className="tf-onboarding__actions">
            <MarkStep step="settings" status="skipped">
              Skip for now
            </MarkStep>
          </div>
        </Panel>
      </div>
    </div>
  );
}
