import { ONBOARDING_STEP_LABELS, type Onboarding } from "@tradefast/types";
import { Panel } from "@tradefast/ui/web";
import Link from "next/link";
import { nextOpenStep, stepPath, visibleSteps } from "../../lib/onboarding";

/**
 * The dashboard's setup checklist. It stays until every step is done, so a
 * skipped step can be finished later.
 */
export function OnboardingChecklist({ onboarding }: { onboarding: Onboarding }) {
  const steps = visibleSteps();
  const next = nextOpenStep(onboarding) ?? steps.find((s) => onboarding.steps[s] !== "done");
  if (!next) return null;
  const finished = steps.filter((s) => onboarding.steps[s] === "done").length;
  return (
    <Panel title={`Finish setting up (${finished} of ${steps.length})`}>
      <ul className="tf-security__list" data-testid="onboarding-checklist">
        {steps.map((s) => {
          const status = onboarding.steps[s];
          return (
            <li key={s} className="tf-security__row">
              <span>
                {status === "done" ? "✓ " : ""}
                {status ? (
                  ONBOARDING_STEP_LABELS[s]
                ) : (
                  <Link href={stepPath(s)}>{ONBOARDING_STEP_LABELS[s]}</Link>
                )}
              </span>
              <span className="tf-security__muted">
                {status === "done" ? (
                  "Done"
                ) : status === "skipped" ? (
                  <Link href={stepPath(s)}>Skipped, finish now</Link>
                ) : (
                  "To do"
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <Link href={stepPath(next)} className="tf-btn tf-btn--primary">
        Continue setup
      </Link>
    </Panel>
  );
}
