import { Button, Spinner, Text, useTheme } from "@tradefast/ui/native";
import { useState } from "react";
import { Platform, Share, StyleSheet, View } from "react-native";
import { AuthScreen, FormMessage } from "./AuthScreen";

/** Shows a new set of recovery codes once. An empty list means they are being made. */
export function RecoveryCodesView({
  codes,
  error,
  onContinue,
}: {
  codes: string[];
  error?: string | null;
  onContinue: () => void;
}) {
  const { colors, borderWidth } = useTheme();
  const [copied, setCopied] = useState(false);
  const asText = `TradeFast recovery codes\n\n${codes.join("\n")}\n\nEach code works once.\n`;

  const save = async () => {
    if (Platform.OS === "web") {
      await globalThis.navigator?.clipboard?.writeText(asText);
      setCopied(true);
    } else {
      await Share.share({ message: asText });
    }
  };

  return (
    <AuthScreen
      title="Save your recovery codes"
      lead="If you lose your phone, each of these codes lets you sign in once. Keep them somewhere safe, such as a password manager. Any earlier codes no longer work."
    >
      <FormMessage error={error ?? null} />
      {codes.length === 0 && !error ? (
        <View style={styles.loading} role="status">
          <Spinner />
          <Text color="textMuted">Making your codes…</Text>
        </View>
      ) : null}
      {codes.length > 0 ? (
        <>
          <View
            testID="recovery-codes"
            style={[
              styles.codes,
              { borderColor: colors.border, borderWidth, backgroundColor: colors.surface },
            ]}
          >
            {codes.map((c, i) => (
              <Text key={c} selectable style={styles.code}>
                <Text color="textMuted">{`${i + 1}. `}</Text>
                {c}
              </Text>
            ))}
          </View>
          <Button variant="secondary" fullWidth onPress={() => void save()}>
            {Platform.OS === "web" ? (copied ? "Copied" : "Copy codes") : "Save or share codes"}
          </Button>
        </>
      ) : null}
      <Button size="lg" fullWidth disabled={codes.length === 0 && !error} onPress={onContinue}>
        I saved my codes, continue
      </Button>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: "row", gap: 8, alignItems: "center" },
  codes: { borderRadius: 12, padding: 16, gap: 8 },
  code: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    letterSpacing: 1,
  },
});
