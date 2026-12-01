import {
  nextOnboardingStep,
  visibleOnboardingSteps,
  type Onboarding,
  type OnboardingStep,
} from "@tradefast/types";

export const ONBOARDING_PATHS: Partial<Record<OnboardingStep, string>> = {
  services: "/onboarding/services",
  workspace: "/onboarding/workspace",
  team: "/onboarding/team",
  import: "/onboarding/import",
  settings: "/onboarding/settings",
};

export const visibleSteps = visibleOnboardingSteps;

export function nextOpenStep(
  onboarding: Pick<Onboarding, "steps">,
  after?: OnboardingStep,
): OnboardingStep | null {
  return nextOnboardingStep(onboarding.steps, after);
}

export function stepPath(step: OnboardingStep | null): string {
  return (step && ONBOARDING_PATHS[step]) ?? "/onboarding";
}
