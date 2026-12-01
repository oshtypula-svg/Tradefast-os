import type { TwoStepSetup } from "@tradefast/api-client";
import { AuthFlowError } from "@tradefast/api-client";
import { COMPANY_ROLE_LABELS, type CompanyRole } from "@tradefast/types";
import { Button, Text, TextField } from "@tradefast/ui/native";
import { emailCode } from "@tradefast/validation";
import { useEffect, useState } from "react";
import { Image, Linking, Platform, StyleSheet, View } from "react-native";
import { AuthScreen, FormMessage } from "./AuthScreen";
import { useSession } from "./session";
import { authFlows } from "./supabase";

/**
 * Asks for a code from an authenticator app, or sets one up. Shown in place
 * of the app until two-step sign-in passes, and from More to add an app.
 */
export function TwoStepScreen({
  mode,
  role,
  companyName,
  onDone,
}: {
  mode: "verify" | "setup" | "add";
  role?: CompanyRole | undefined;
  companyName?: string | undefined;
  onDone?: () => void;
}) {
  const { twoStep, refreshTwoStep, finishPasswordReset } = useSession();
  const [setup, setSetup] = useState<TwoStepSetup | null>(null);
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode === "verify") return;
    authFlows
      .startTwoStepSetup()
      .then(setSetup)
      .catch((e: unknown) =>
        setError(e instanceof AuthFlowError ? e.message : "Something went wrong. Try again."),
      );
  }, [mode]);

  const factorId = setup?.factorId ?? twoStep?.factors[0]?.id;

  const submit = async () => {
    const parsed = emailCode.safeParse(code);
    setFieldError(parsed.success ? undefined : "Enter the 6-digit code from your app");
    setError(null);
    if (!parsed.success || !factorId) return;
    setBusy(true);
    try {
      await authFlows.verifyTwoStep(factorId, parsed.data);
      await finishPasswordReset();
      await refreshTwoStep();
      onDone?.();
    } catch (e) {
      setError(e instanceof AuthFlowError ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === "verify"
      ? "Enter your app code"
      : mode === "add"
        ? "Add an authenticator app"
        : "Turn on two-step sign-in";
  const lead =
    mode === "verify"
      ? "Open your authenticator app and enter the 6-digit code for TradeFast."
      : mode === "add"
        ? "Keep a second app or phone as a backup, in case you lose this one."
        : role
          ? `As ${role === "owner" ? "an" : "a"} ${COMPANY_ROLE_LABELS[role].toLowerCase()} of ${companyName ?? "your company"}, you can see money and company settings, so TradeFast asks for a code from an authenticator app each time you sign in on a new device.`
          : undefined;

  return (
    <AuthScreen title={title} lead={lead}>
      <FormMessage error={error} />
      {mode !== "verify" && setup ? (
        <View style={styles.setup}>
          <Text>
            1. Open an authenticator app, such as Google Authenticator, 1Password or Authy.
          </Text>
          <Text>
            2.{" "}
            {Platform.OS === "web" ? "Scan this QR code, or type" : "Tap the button below, or type"}{" "}
            the key.
          </Text>
          <Text>3. Enter the 6-digit code the app shows.</Text>
          {Platform.OS === "web" ? (
            <Image
              source={{ uri: setup.qrCode }}
              style={styles.qr}
              accessibilityLabel="QR code for your authenticator app"
            />
          ) : (
            <Button variant="secondary" fullWidth onPress={() => void Linking.openURL(setup.uri)}>
              Open authenticator app
            </Button>
          )}
          <Text color="textMuted" selectable testID="totp-secret">
            {setup.secret}
          </Text>
        </View>
      ) : null}
      <TextField
        label="6-digit code"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        error={fieldError}
      />
      <Button size="lg" fullWidth loading={busy} onPress={() => void submit()}>
        {mode === "verify" ? "Confirm" : "Turn on two-step sign-in"}
      </Button>
      {mode === "add" ? (
        <Button variant="ghost" fullWidth onPress={() => onDone?.()}>
          Cancel
        </Button>
      ) : (
        <Button variant="ghost" fullWidth onPress={() => void authFlows.signOut()}>
          Sign out
        </Button>
      )}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  setup: { gap: 8 },
  qr: { width: 180, height: 180, backgroundColor: "#fff" },
});
