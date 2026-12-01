import { ONBOARDING_STEP_LABELS, type Onboarding, type OnboardingStep } from "@tradefast/types";
import { Button } from "@tradefast/ui/web";
import Link from "next/link";
import { stepPath, visibleSteps } from "../../lib/onboarding";
import { markStepAction } from "./actions";

const STATUS_TEXT = { done: "Done", skipped: "Skipped" } as const;

/** The steps, where the person is, and what is done or skipped. */
export function StepNav({
  onboarding,
  current,
}: {
  onboarding: Onboarding;
  current?: OnboardingStep;
}) {
  return (
    <nav aria-label="Setup steps" className="tf-onboarding__nav">
      <ol>
        {visibleSteps().map((step, i) => {
          const status = onboarding.steps[step];
          const label = (
            <>
              <span className="tf-onboarding__num" aria-hidden>
                {status === "done" ? "✓" : i + 1}
              </span>
              <span>
                {ONBOARDING_STEP_LABELS[step]}
                {status && <span className="tf-onboarding__status"> · {STATUS_TEXT[status]}</span>}
              </span>
            </>
          );
          return (
            <li
              key={step}
              className={
                step === current ? "tf-onboarding__item is-current" : "tf-onboarding__item"
              }
              data-status={status ?? "todo"}
            >
              {step === "company" ? (
                <Link href="/company">{label}</Link>
              ) : (
                <Link href={stepPath(step)} aria-current={step === current ? "step" : undefined}>
                  {label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Mark a step done or skipped without saving anything. */
export function MarkStep({
  step,
  status,
  children,
  variant = "ghost",
}: {
  step: Exclude<OnboardingStep, "company">;
  status: "done" | "skipped";
  children: string;
  variant?: "primary" | "ghost";
}) {
  return (
    <form action={markStepAction}>
      <input type="hidden" name="step" value={step} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={variant}>
        {children}
      </Button>
    </form>
  );
}
