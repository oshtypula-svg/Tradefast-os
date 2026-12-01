import type { TwoStepSetup } from "@tradefast/api-client";
import { ApiClientError, AuthFlowError } from "@tradefast/api-client";
import { COMPANY_ROLE_LABELS, type CompanyRole } from "@tradefast/types";
import { Button, Text, TextField } from "@tradefast/ui/native";
import { emailCode, recoveryCode } from "@tradefast/validation";
import { useEffect, useState } from "react";
import { Image, Linking, Platform, StyleSheet, View } from "react-native";
import { api } from "../company/CompanyContext";
import { AuthScreen, FormMessage } from "./AuthScreen";
import { useSession } from "./session";
import { authFlows } from "./supabase";

function message(e: unknown): string {
  return e instanceof AuthFlowError ? e.message : "Something went wrong. Try again.";
}

/** The QR code arrives as a raw SVG data URL; escape it so the browser can draw it. */
function svgDataUri(qr: string): string {
  const comma = qr.indexOf(",");
  if (comma < 0 || qr.slice(0, comma).endsWith(";base64")) return qr;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.slice(comma + 1))}`;
}

/**
 * Asks for a code from an authenticator app, or sets one up. Shown in place
 * of the app until two-step sign-in passes, and from More to add an app.
 * Turning it on for the first time shows recovery codes next; a recovery
 * code can stand in for a lost app.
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
  const { refreshTwoStep, finishPasswordReset, setNewRecoveryCodes } = useSession();
  const [setup, setSetup] = useState<TwoStepSetup | null>(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode === "verify") return;
    setUseRecovery(false);
    authFlows
      .startTwoStepSetup()
      .then(setSetup)
      .catch((e: unknown) => setError(message(e)));
  }, [mode]);

  const submit = async () => {
    const parsed = emailCode.safeParse(code);
    setFieldError(parsed.success ? undefined : "Enter the 6-digit code from your app");
    setError(null);
    if (!parsed.success) return;
    if (mode !== "verify" && !setup) return;
    setBusy(true);
    try {
      if (setup) await authFlows.verifyTwoStep(setup.factorId, parsed.data);
      else await authFlows.verifyAnyTwoStep(parsed.data);
    } catch (e) {
      setError(message(e));
      setBusy(false);
      return;
    }
    // Hold the app on the recovery codes screen while they are made.
    if (mode === "setup") setNewRecoveryCodes([]);
    try {
      if (mode === "setup") setNewRecoveryCodes(await api.createRecoveryCodes());
      await finishPasswordReset();
      await refreshTwoStep();
      onDone?.();
    } catch (e) {
      // Two-step sign-in is on; codes can be made later from More.
      if (mode === "setup") setNewRecoveryCodes(null);
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const redeem = async () => {
    const parsed = recoveryCode.safeParse(code);
    setFieldError(parsed.success ? undefined : "Enter a 10-character recovery code");
    setError(null);
    if (!parsed.success) return;
    setBusy(true);
    try {
      await api.useRecoveryCode(parsed.data);
      // The token still lists the removed apps until it is refreshed.
      await authFlows.refreshSession();
      setRecovered(true);
      setCode("");
      await refreshTwoStep();
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "invalid_input") {
        setFieldError("That code is wrong or already used.");
      } else if (e instanceof ApiClientError && e.code === "rate_limited") {
        setError("Too many wrong codes. Wait 15 minutes and try again.");
      } else {
        setError(message(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const recovering = mode === "verify" && useRecovery;
  const title = recovering
    ? "Use a recovery code"
    : mode === "verify"
      ? "Enter your app code"
      : mode === "add"
        ? "Add an authenticator app"
        : "Turn on two-step sign-in";
  const lead = recovering
    ? "Lost the phone with your authenticator app? Enter one of your recovery codes. Your authenticator apps are then removed, so you can set up a new one."
    : mode === "verify"
      ? "Open your authenticator app and enter the 6-digit code for TradeFast."
      : mode === "add"
        ? "Keep a second app or phone as a backup, in case you lose this one."
        : role
          ? `As ${role === "owner" ? "an" : "a"} ${COMPANY_ROLE_LABELS[role].toLowerCase()} of ${companyName ?? "your company"}, you can see money and company settings, so TradeFast asks for a code from an authenticator app each time you sign in on a new device.`
          : undefined;

  return (
    <AuthScreen title={title} lead={lead}>
      <FormMessage
        error={error}
        notice={
          recovered && mode === "setup"
            ? "Recovery code accepted. Set up an authenticator app on your new phone to continue."
            : null
        }
      />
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
              source={{ uri: svgDataUri(setup.qrCode) }}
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
      {recovering ? (
        <TextField
          key="recovery"
          label="Recovery code"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          hint="One of the 10 codes you saved when you turned on two-step sign-in, like ABCDE-FGHJK."
          error={fieldError}
        />
      ) : (
        <TextField
          key="app"
          label="6-digit code"
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          error={fieldError}
        />
      )}
      <Button
        size="lg"
        fullWidth
        loading={busy}
        onPress={() => void (recovering ? redeem() : submit())}
      >
        {recovering
          ? "Use recovery code"
          : mode === "verify"
            ? "Confirm"
            : "Turn on two-step sign-in"}
      </Button>
      {mode === "verify" ? (
        <Button
          variant="ghost"
          fullWidth
          onPress={() => {
            setUseRecovery(!useRecovery);
            setCode("");
            setFieldError(undefined);
            setError(null);
          }}
        >
          {useRecovery ? "Use an app code instead" : "Lost your phone? Use a recovery code"}
        </Button>
      ) : null}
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
