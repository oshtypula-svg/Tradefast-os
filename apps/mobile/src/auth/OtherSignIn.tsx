import { AuthFlowError, fetchAuthServerMethods } from "@tradefast/api-client";
import { parseSignInMethods } from "@tradefast/types";
import { Button, Text } from "@tradefast/ui/native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { FormMessage } from "./AuthScreen";
import { authFlows, supabasePublishableKey, supabaseUrl } from "./supabase";

/** Turned on per build with EXPO_PUBLIC_AUTH_EXTRA_METHODS, such as "google,passkey". */
const METHODS = parseSignInMethods(process.env["EXPO_PUBLIC_AUTH_EXTRA_METHODS"]);
const UNAVAILABLE = "That sign-in option isn't available yet. Use your email instead.";

function message(e: unknown): string {
  return e instanceof AuthFlowError ? e.message : "Something went wrong. Try again.";
}

/** Passkeys need the browser's WebAuthn API: the web build only for now. */
function passkeysHere(): boolean {
  return (
    Platform.OS === "web" &&
    typeof globalThis.PublicKeyCredential !== "undefined" &&
    typeof globalThis.navigator?.credentials !== "undefined"
  );
}

/** Sign in with Apple on iPhone: Apple's own sheet, then Supabase checks the token. */
async function nativeApple(): Promise<void> {
  const rawNonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashed,
  });
  if (!credential.identityToken) throw new AuthFlowError("unknown");
  await authFlows.signInWithAppleToken(credential.identityToken, rawNonce);
}

/** Apple elsewhere, and Google: the provider's page in a browser, back with a code. */
async function browserProvider(provider: "apple" | "google"): Promise<void> {
  const redirectTo = Linking.createURL("auth-callback");
  const url = await authFlows.providerSignInUrl(provider, redirectTo);
  if (Platform.OS === "web") {
    globalThis.location.assign(url);
    return;
  }
  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type !== "success") return;
  const code = new URL(result.url).searchParams.get("code");
  if (!code) throw new AuthFlowError("code_invalid");
  await authFlows.exchangeCode(code);
}

/** Apple, Google and passkey buttons. Nothing shows until they are turned on. */
export function OtherSignIn() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const providers = METHODS.filter((m): m is "apple" | "google" => m !== "passkey");
  const showPasskey = METHODS.includes("passkey") && passkeysHere();
  if (providers.length === 0 && !showPasskey) return null;

  const run = (name: "apple" | "google" | "passkey", work: () => Promise<void>) => async () => {
    setBusy(name);
    setError(null);
    try {
      const server = await fetchAuthServerMethods(supabaseUrl, supabasePublishableKey);
      if (!server[name]) return setError(UNAVAILABLE);
      await work();
      // On success the session changes and the app moves on by itself.
    } catch (e) {
      // Closing Apple's sheet is not an error worth showing.
      if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return;
      setError(message(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.stack}>
      <Text color="textMuted" style={styles.or} role="heading" aria-level={2}>
        Or
      </Text>
      <FormMessage error={error} />
      {showPasskey ? (
        <Button
          variant="secondary"
          fullWidth
          loading={busy === "passkey"}
          onPress={() => void run("passkey", () => authFlows.signInWithPasskey())()}
        >
          Sign in with a passkey
        </Button>
      ) : null}
      {providers.map((provider) =>
        provider === "apple" && Platform.OS === "ios" ? (
          <AppleAuthentication.AppleAuthenticationButton
            key={provider}
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={12}
            style={styles.apple}
            onPress={() => void run("apple", nativeApple)()}
          />
        ) : (
          <Button
            key={provider}
            variant="secondary"
            fullWidth
            loading={busy === provider}
            onPress={() => void run(provider, () => browserProvider(provider))()}
          >
            {provider === "apple" ? "Continue with Apple" : "Continue with Google"}
          </Button>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, marginTop: 8 },
  or: { textAlign: "center" },
  apple: { width: "100%", height: 48 },
});
