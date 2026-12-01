import { PageHeader } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { nextOpenStep, stepPath } from "../../../lib/onboarding";
import { StepNav } from "../../onboarding/StepNav";
import { loadOnboarding } from "./load";

export const metadata: Metadata = { title: "Set up" };

/** Goes to the next step still to do, or says everything is set up. */
export default async function OnboardingPage() {
  const { onboarding } = await loadOnboarding();
  const next = nextOpenStep(onboarding);
  if (next) redirect(stepPath(next));
  return (
    <div className="tf-company-page">
      <PageHeader
        title="You're set up"
        description="Change any of this later from the steps below or from Settings."
      />
      <div className="tf-onboarding">
        <StepNav onboarding={onboarding} />
        <div>
          <p>
            Everything on the setup list is done or skipped. Skipped steps stay here to finish any
            time.
          </p>
          <Link href="/" className="tf-btn tf-btn--primary">
            Go to the dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
