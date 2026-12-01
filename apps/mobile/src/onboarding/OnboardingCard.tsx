import { can } from "@tradefast/permissions";
import { ONBOARDING_STEP_LABELS, visibleOnboardingSteps, type Onboarding } from "@tradefast/types";
import { Card, ListRow, Text } from "@tradefast/ui/native";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { api, useCompany } from "../company/CompanyContext";
import { STEP_ROUTES } from "./steps";

/** "Finish setting up" on the home screen, for people who can change the company. */
export function OnboardingCard() {
  const { current, access } = useCompany();
  const companyId = current?.companyId ?? "";
  const allowed = can(access, "company.edit");
  const [onboarding, setOnboarding] = useState<Onboarding | null>(null);

  const load = useCallback(() => {
    if (!companyId || !allowed) {
      setOnboarding(null);
      return;
    }
    api
      .onboarding(companyId)
      .then(setOnboarding)
      .catch(() => setOnboarding(null));
  }, [companyId, allowed]);
  useFocusEffect(load);

  if (!onboarding) return null;
  const steps = visibleOnboardingSteps();
  // Stays until every step is done; skipped steps keep it on screen.
  const finished = steps.filter((s) => onboarding.steps[s] === "done").length;
  if (finished === steps.length) return null;
  return (
    <Card padded={false} testID="onboarding-card">
      <View style={{ padding: 16, gap: 4 }}>
        <Text variant="heading" role="heading" aria-level={2}>
          Finish setting up
        </Text>
        <Text color="textMuted">
          {finished} of {steps.length} done. Skip anything and finish it later.
        </Text>
      </View>
      {steps.map((s) => {
        const status = onboarding.steps[s];
        const route = STEP_ROUTES[s];
        return (
          <ListRow
            key={s}
            title={`${status === "done" ? "✓ " : ""}${ONBOARDING_STEP_LABELS[s]}`}
            subtitle={status === "done" ? "Done" : status === "skipped" ? "Skipped" : "To do"}
            {...(route && status !== "done" ? { onPress: () => router.push(route) } : {})}
          />
        );
      })}
    </Card>
  );
}
