import { nextOnboardingStep, type Onboarding, type OnboardingStep } from "@tradefast/types";
import { router, type Href } from "expo-router";

export const STEP_ROUTES: Partial<Record<OnboardingStep, Href>> = {
  services: "/setup/services",
  workspace: "/setup/workspace",
  team: "/setup/team",
  import: "/setup/import",
  settings: "/setup/settings",
};

/** Opens the next step still to do after `after`, or goes home when none is left. */
export function goToNextStep(onboarding: Onboarding, after: OnboardingStep): void {
  const next = nextOnboardingStep(onboarding.steps, after);
  const route = next ? STEP_ROUTES[next] : undefined;
  if (route) router.replace(route);
  else router.replace("/");
}
