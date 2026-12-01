import { ApiClientError } from "@tradefast/api-client";
import type { MeasurementUnits } from "@tradefast/types";
import { Button, Text, TextField, useTheme } from "@tradefast/ui/native";
import { companySettingsInput, fieldErrors } from "@tradefast/validation";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { api, useCompany } from "../../src/company/CompanyContext";
import { goToNextStep } from "../../src/onboarding/steps";

const UNITS: [MeasurementUnits, string][] = [
  ["imperial", "US (°F, BTU/h, CFM, inches, feet)"],
  ["metric", "Metric (°C, kW, L/s, mm, metres)"],
];

/** Setup: contact details and units. */
export default function SettingsStep() {
  const { current } = useCompany();
  const { colors, borderWidth } = useTheme();
  const companyId = current?.companyId ?? "";
  const [phone, setPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [units, setUnits] = useState<MeasurementUnits>("imperial");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    api
      .onboarding(companyId)
      .then(({ settings }) => {
        setPhone(settings.phone ?? "");
        setContactEmail(settings.contactEmail ?? "");
        setWebsite(settings.website ?? "");
        setUnits(settings.units);
      })
      .catch(() => setError("Can't load your setup right now."));
  }, [companyId]);

  const save = async () => {
    const parsed = companySettingsInput.safeParse({ phone, contactEmail, website, units });
    setFields(parsed.success ? {} : fieldErrors(parsed.error));
    setError(null);
    if (!parsed.success) return;
    setBusy(true);
    try {
      goToNextStep(await api.saveSettings(companyId, parsed.data), "settings");
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "invalid_input") setFields(e.fields ?? {});
      else setError("We couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const skip = async () => {
    setBusy(true);
    try {
      goToNextStep(await api.setOnboardingStep(companyId, "settings", "skipped"), "settings");
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Contact details and units"
      lead="How customers reach you, and how TradeFast measures."
    >
      <FormMessage error={error} />
      <TextField
        label="Business phone"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={fields["phone"]}
      />
      <TextField
        label="Email for customers"
        value={contactEmail}
        onChangeText={setContactEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        error={fields["contactEmail"]}
      />
      <TextField
        label="Website"
        value={website}
        onChangeText={setWebsite}
        keyboardType="url"
        autoCapitalize="none"
        error={fields["website"]}
      />
      <View role="radiogroup" aria-label="Units" style={{ gap: 8 }}>
        <Text variant="label">Units</Text>
        {UNITS.map(([value, label]) => {
          const on = units === value;
          return (
            <Pressable
              key={value}
              role="radio"
              aria-checked={on}
              onPress={() => setUnits(value)}
              style={{
                minHeight: 48,
                padding: 12,
                borderRadius: 12,
                borderWidth,
                borderColor: on ? colors.primary : colors.borderStrong,
                justifyContent: "center",
              }}
            >
              <Text variant="label">{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Button fullWidth loading={busy} onPress={() => void save()}>
        Save and continue
      </Button>
      <Button variant="ghost" fullWidth disabled={busy} onPress={() => void skip()}>
        Skip for now
      </Button>
      <Button variant="ghost" fullWidth onPress={() => router.back()}>
        Back
      </Button>
    </AuthScreen>
  );
}
