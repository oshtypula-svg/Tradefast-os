import { Button, Text, useTheme } from "@tradefast/ui/native";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { APP_NAME } from "../src/app-info";

export default function Home() {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text variant="title" color="primary">
        {APP_NAME}
      </Text>
      <Text color="textMuted" style={styles.body}>
        Owner and technician app. Placeholder from Phase 00.
      </Text>
      <Button variant="secondary" onPress={() => router.push("/styleguide")}>
        Open style guide
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  body: { textAlign: "center" },
});
