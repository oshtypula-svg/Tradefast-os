import { Text, useTheme } from "@tradefast/ui/native";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Shared frame for the sign-in screens: wordmark, title, then the form. */
export function AuthScreen({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string | undefined;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      role="main"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View
          accessible
          accessibilityLabel="TradeFast"
          accessibilityRole="image"
          style={styles.brand}
        >
          <Text
            variant="title"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            tradefast
            <Text variant="title" color="primary">
              .
            </Text>
          </Text>
        </View>
        <Text variant="title" role="heading" aria-level={1}>
          {title}
        </Text>
        {lead ? <Text color="textMuted">{lead}</Text> : null}
        <View style={styles.form}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Form-level error or notice, announced by screen readers. */
export function FormMessage({ error, notice }: { error?: string | null; notice?: string | null }) {
  const { colors, borderWidth } = useTheme();
  const message = error ?? notice;
  if (!message) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      role={error ? "alert" : "status"}
      style={[styles.message, { borderColor: error ? colors.danger : colors.success, borderWidth }]}
    >
      <Text>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 12, maxWidth: 480, width: "100%", alignSelf: "center" },
  brand: { marginBottom: 12 },
  form: { gap: 16, marginTop: 8 },
  message: { padding: 12, borderRadius: 8 },
});
