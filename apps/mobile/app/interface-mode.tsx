import { Button } from "@tradefast/ui/native";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AuthScreen, FormMessage } from "../src/auth/AuthScreen";
import { useCompany } from "../src/company/CompanyContext";
import { ModePicker, type ModeChoice } from "../src/workspace/ModePicker";

/** The person's own interface mode in the company in use. */
export default function InterfaceModeScreen() {
  const { preferences, setInterfaceMode } = useCompany();
  const [choice, setChoice] = useState<ModeChoice>("default");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (preferences) setChoice(preferences.chosen ? preferences.mode : "default");
  }, [preferences]);

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await setInterfaceMode(choice === "default" ? null : choice);
      setNotice("Saved.");
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Interface mode" lead="Choose how much TradeFast shows you in this company.">
      <FormMessage error={error} notice={notice} />
      {preferences && (
        <ModePicker value={choice} defaultMode={preferences.defaultMode} onChange={setChoice} />
      )}
      <Button fullWidth loading={busy} disabled={!preferences} onPress={() => void save()}>
        Save
      </Button>
      <Button variant="ghost" fullWidth onPress={() => router.back()}>
        Back
      </Button>
    </AuthScreen>
  );
}
