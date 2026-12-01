import { Button, Text } from "@tradefast/ui/native";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { api, useCompany } from "../../src/company/CompanyContext";
import { goToNextStep } from "../../src/onboarding/steps";
import { ModePicker, type ModeChoice } from "../../src/workspace/ModePicker";

const WORKSPACE_NAMES = {
  owner: "the owner workspace",
  office: "the office workspace",
  field: "the field workspace",
} as const;

/** Setup: the person's own interface mode. */
export default function WorkspaceStep() {
  const { current, preferences, setInterfaceMode } = useCompany();
  const companyId = current?.companyId ?? "";
  const [choice, setChoice] = useState<ModeChoice>("default");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (preferences) setChoice(preferences.chosen ? preferences.mode : "default");
  }, [preferences]);

  const finish = async (status: "done" | "skipped") => {
    setBusy(true);
    setError(null);
    try {
      if (status === "done") await setInterfaceMode(choice === "default" ? null : choice);
      goToNextStep(await api.setOnboardingStep(companyId, "workspace", status), "workspace");
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Your workspace"
      lead="Choose how much TradeFast shows you. Everyone on your team can choose their own."
    >
      <FormMessage error={error} />
      {preferences && (
        <>
          <Text color="textMuted">
            Your role uses {WORKSPACE_NAMES[preferences.workspace]}. Field roles start in Simple
            mode, everyone else in Professional.
          </Text>
          <ModePicker value={choice} defaultMode={preferences.defaultMode} onChange={setChoice} />
        </>
      )}
      <Button fullWidth loading={busy} disabled={!preferences} onPress={() => void finish("done")}>
        Save and continue
      </Button>
      <Button variant="ghost" fullWidth disabled={busy} onPress={() => void finish("skipped")}>
        Skip for now
      </Button>
      <Button variant="ghost" fullWidth onPress={() => router.back()}>
        Back
      </Button>
    </AuthScreen>
  );
}
