import { PageHeader, Panel } from "@tradefast/ui/web";
import type { Metadata } from "next";
import { MarkStep, StepNav } from "../../../onboarding/StepNav";
import { ServicesForm } from "../../../onboarding/ServicesForm";
import { loadOnboarding } from "../load";

export const metadata: Metadata = { title: "Services · Set up" };

export default async function ServicesStep() {
  const { onboarding } = await loadOnboarding();
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Services and service area"
        description="What you do and where you go. This shapes job types, estimates and scheduling."
      />
      <div className="tf-onboarding">
        <StepNav onboarding={onboarding} current="services" />
        <Panel title="Services">
          <ServicesForm services={onboarding.services} />
          <div className="tf-onboarding__actions">
            <MarkStep step="services" status="skipped">
              Skip for now
            </MarkStep>
          </div>
        </Panel>
      </div>
    </div>
  );
}
