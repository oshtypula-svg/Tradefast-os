import { ApiClientError } from "@tradefast/api-client";
import { HVAC_CATEGORIES, HVAC_CATEGORY_LABELS, type HvacCategory } from "@tradefast/types";
import { Button, Checkbox, Text, TextField } from "@tradefast/ui/native";
import { companyServicesInput, fieldErrors, postalCodeList } from "@tradefast/validation";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { api, useCompany } from "../../src/company/CompanyContext";
import { goToNextStep } from "../../src/onboarding/steps";

/** Setup: kinds of work and the area served. */
export default function ServicesStep() {
  const { current } = useCompany();
  const companyId = current?.companyId ?? "";
  const [categories, setCategories] = useState<HvacCategory[]>([]);
  const [radius, setRadius] = useState("");
  const [codes, setCodes] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    api
      .onboarding(companyId)
      .then((o) => {
        setCategories(o.services.categories);
        setRadius(o.services.serviceRadiusMiles?.toString() ?? "");
        setCodes(o.services.servicePostalCodes.join("\n"));
      })
      .catch(() => setError("Can't load your setup right now."));
  }, [companyId]);

  const toggle = (c: HvacCategory, on: boolean) =>
    setCategories((prev) => (on ? [...prev, c] : prev.filter((x) => x !== c)));

  const save = async () => {
    const typed = radius.trim();
    const list = postalCodeList.safeParse(codes);
    const parsed = companyServicesInput.safeParse({
      categories,
      serviceRadiusMiles: typed === "" ? null : /^\d{1,4}$/.test(typed) ? Number(typed) : 0.5,
      servicePostalCodes: list.success ? list.data : [],
    });
    const next = parsed.success ? {} : fieldErrors(parsed.error);
    if (!list.success)
      next["servicePostalCodes"] = list.error.issues[0]?.message ?? "Check the codes";
    setFields(next);
    setError(null);
    if (!parsed.success || !list.success) return;
    setBusy(true);
    try {
      goToNextStep(await api.saveServices(companyId, parsed.data), "services");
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
      goToNextStep(await api.setOnboardingStep(companyId, "services", "skipped"), "services");
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Services and service area" lead="What you do and where you go.">
      <FormMessage error={error} />
      <View role="group" aria-label="Kinds of work" style={{ gap: 4 }}>
        <Text variant="label">Kinds of work</Text>
        {HVAC_CATEGORIES.map((c) => (
          <Checkbox
            key={c}
            label={HVAC_CATEGORY_LABELS[c]}
            value={categories.includes(c)}
            onValueChange={(on) => toggle(c, on)}
          />
        ))}
        {fields["categories"] ? (
          <Text color="danger" variant="caption">
            {fields["categories"]}
          </Text>
        ) : null}
      </View>
      <TextField
        label="Service radius (miles)"
        value={radius}
        onChangeText={setRadius}
        keyboardType="number-pad"
        hint="How far from your company address you take work."
        error={fields["serviceRadiusMiles"]}
      />
      <TextField
        label="ZIP or postal codes you serve"
        value={codes}
        onChangeText={setCodes}
        multiline
        autoCapitalize="characters"
        hint="One per line or separated by commas. Optional."
        error={fields["servicePostalCodes"]}
      />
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
