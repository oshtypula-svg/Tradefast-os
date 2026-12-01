import { colors } from "@tradefast/ui";
import { StyleSheet, Text, View } from "react-native";
import { APP_NAME } from "../src/app-info";

export default function Home() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{APP_NAME}</Text>
      <Text style={styles.body}>Owner and technician app. Placeholder from Phase 00.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.obsidian,
    padding: 24,
  },
  title: { color: colors.mint, fontSize: 28, fontWeight: "700" },
  body: { color: colors.cloud, marginTop: 8, textAlign: "center" },
});
