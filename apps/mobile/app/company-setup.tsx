import { ApiClientError } from "@tradefast/api-client";
import { HVAC_CATEGORIES, HVAC_CATEGORY_LABELS, type HvacCategory } from "@tradefast/types";
import { Button, Checkbox, Text, TextField } from "@tradefast/ui/native";
import { createCompanyInput, fieldErrors } from "@tradefast/validation";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { AuthScreen, FormMessage } from "../src/auth/AuthScreen";
import { deviceSettings } from "../src/auth/storage";
import { api, newRequestKey, useCompany } from "../src/company/CompanyContext";
import { INVITE_SETTING } from "../src/team/invite";

/** New company setup: the first one after sign-up, or another one later. */
export default function CompanySetup() {
  const { memberships, refresh } = useCompany();
  const first = memberships.length === 0;

  // Someone who signed up from an invite link goes back to it to join.
  useEffect(() => {
    if (!first) return;
    void Promise.resolve(deviceSettings.get(INVITE_SETTING)).then((token) => {
      if (token) router.replace(`/invite/${token}`);
    });
  }, [first]);
  const [name, setName] = useState("");
  const [categories, setCategories] = useState<HvacCategory[]>([]);
  const [timeZone, setTimeZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [countryCode, setCountryCode] = useState("US");
  // One key for this screen: a retry after a dropped connection is the same request.
  const [requestKey] = useState(newRequestKey);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (c: HvacCategory, on: boolean) =>
    setCategories((list) => (on ? [...list, c] : list.filter((x) => x !== c)));

  const submit = async () => {
    const parsed = createCompanyInput.safeParse({
      name,
      categories,
      timeZone,
      addressLine1,
      city,
      region,
      postalCode,
      countryCode,
    });
    setFields(parsed.success ? {} : fieldErrors(parsed.error));
    setError(null);
    if (!parsed.success) return;
    setBusy(true);
    try {
      const { company } = await api.createCompany(parsed.data, requestKey);
      await refresh(company.id);
      router.replace("/");
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "invalid_input") setFields(e.fields);
      else setError("We couldn't reach TradeFast. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title={first ? "Set up your company" : "Add a company"}
      lead={
        first
          ? "Tell us about your business. You'll be its owner, and you can invite your team later."
          : "You'll be the owner of the new company. Your other companies stay as they are."
      }
    >
      <FormMessage error={error} />
      <TextField
        label="Company name"
        value={name}
        onChangeText={setName}
        autoComplete="organization"
        textContentType="organizationName"
        error={fields["name"]}
      />
      <View role="group" aria-label="Kinds of work" style={{ gap: 4 }}>
        <Text variant="label">Kinds of work</Text>
        <Text variant="caption" color="textMuted">
          Choose every kind your company does. You can change this later.
        </Text>
        {HVAC_CATEGORIES.map((c) => (
          <Checkbox
            key={c}
            label={HVAC_CATEGORY_LABELS[c]}
            value={categories.includes(c)}
            onValueChange={(on) => toggle(c, on)}
          />
        ))}
        {fields["categories"] ? (
          <Text variant="caption" color="danger" role="alert">
            {fields["categories"]}
          </Text>
        ) : null}
      </View>
      <TextField
        label="Time zone"
        value={timeZone}
        onChangeText={setTimeZone}
        autoCapitalize="none"
        autoCorrect={false}
        hint="Set from this phone. Use a name like America/Chicago."
        error={fields["timeZone"]}
      />
      <TextField
        label="Street address"
        value={addressLine1}
        onChangeText={setAddressLine1}
        autoComplete="street-address"
        textContentType="streetAddressLine1"
        error={fields["addressLine1"]}
      />
      <TextField
        label="City"
        value={city}
        onChangeText={setCity}
        textContentType="addressCity"
        error={fields["city"]}
      />
      <TextField
        label="State or province"
        value={region}
        onChangeText={setRegion}
        textContentType="addressState"
        error={fields["region"]}
      />
      <TextField
        label="ZIP or postal code"
        value={postalCode}
        onChangeText={setPostalCode}
        autoComplete="postal-code"
        textContentType="postalCode"
        error={fields["postalCode"]}
      />
      <TextField
        label="Country code"
        value={countryCode}
        onChangeText={setCountryCode}
        autoCapitalize="characters"
        maxLength={2}
        hint="Two letters, such as US or CA."
        error={fields["countryCode"]}
      />
      <Button size="lg" fullWidth loading={busy} onPress={() => void submit()}>
        Create company
      </Button>
      {!first ? (
        <Button variant="ghost" fullWidth onPress={() => router.back()}>
          Cancel
        </Button>
      ) : null}
    </AuthScreen>
  );
}
