import { nativeTextStyle } from "@tradefast/ui";
import { StyleSheet, Text, View } from "react-native";
import { APP_NAME } from "../src/app-info";
import { useTheme } from "../src/theme";

export default function Home() {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[nativeTextStyle("title"), { color: colors.primary }]}>{APP_NAME}</Text>
      <Text style={[nativeTextStyle("body"), styles.body, { color: colors.textMuted }]}>
        Owner and technician app. Placeholder from Phase 00.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  body: { marginTop: 8, textAlign: "center" },
});
