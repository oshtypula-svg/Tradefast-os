import { Button, Text } from "@tradefast/ui/native";
import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { api, useCompany } from "../../src/company/CompanyContext";
import { goToNextStep } from "../../src/onboarding/steps";

/** Setup: invite the team from the Team screen, then continue or skip. */
export default function TeamStep() {
  const { current } = useCompany();
  const companyId = current?.companyId ?? "";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mark = async (status: "done" | "skipped") => {
    setBusy(true);
    setError(null);
    try {
      goToNextStep(await api.setOnboardingStep(companyId, "team", status), "team");
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Invite your team"
      lead="Invite people by email with a role. They get a link to join this company."
    >
      <FormMessage error={error} />
      <Button variant="secondary" fullWidth onPress={() => router.push("/team")}>
        Open the team screen
      </Button>
      <Text color="textMuted">Come back here when you're done inviting.</Text>
      <Button fullWidth loading={busy} onPress={() => void mark("done")}>
        Continue
      </Button>
      <Button variant="ghost" fullWidth disabled={busy} onPress={() => void mark("skipped")}>
        Skip for now
      </Button>
    </AuthScreen>
  );
}
