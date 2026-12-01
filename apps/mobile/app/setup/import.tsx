import { Button, Text } from "@tradefast/ui/native";
import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { api, useCompany } from "../../src/company/CompanyContext";
import { goToNextStep } from "../../src/onboarding/steps";

/**
 * Setup: bringing in data. Choosing and mapping a CSV file happens on the
 * web for now; importing on the phone is planned (DEVELOPMENT_STATUS.md).
 */
export default function ImportStep() {
  const { current } = useCompany();
  const companyId = current?.companyId ?? "";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async (status: "done" | "skipped") => {
    setBusy(true);
    setError(null);
    try {
      goToNextStep(await api.setOnboardingStep(companyId, "import", status), "import");
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Bring in your data"
      lead="Start from a spreadsheet instead of typing everything in."
    >
      <FormMessage error={error} />
      <Text>
        On a computer, open TradeFast on the web and go to Settings, then Imports. Save your
        spreadsheet as CSV, match its columns, check the rows and import.
      </Text>
      <Text color="textMuted">
        Your team can come in now. Customers, equipment and your pricebook join as those areas are
        built.
      </Text>
      <Button fullWidth loading={busy} onPress={() => void finish("done")}>
        Continue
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
