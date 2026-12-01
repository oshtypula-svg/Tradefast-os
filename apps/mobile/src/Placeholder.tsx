import { EmptyState, Text, useTheme } from "@tradefast/ui/native";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Placeholder screen for areas built in later phases. */
export function Placeholder({
  title,
  phase,
  area,
}: {
  title: string;
  phase: number;
  area: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      role="main"
      style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 16 }]}
    >
      <Text variant="title" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <EmptyState
        title={`${title} is planned for Phase ${String(phase).padStart(2, "0")}`}
        description={`${area}. Nothing is built here yet.`}
      />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 }, title: { paddingHorizontal: 16 } });
