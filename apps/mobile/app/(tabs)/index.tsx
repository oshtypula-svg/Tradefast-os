import { EmptyState, MyWorkHeader, useTheme } from "@tradefast/ui/native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Technician home. The current-job design arrives in Phase 01 step 8. */
export default function MyWork() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  return (
    <View
      role="main"
      style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 8 }]}
    >
      <ScrollView>
        <MyWorkHeader
          firstName="Avery"
          dateLabel={dateLabel}
          clockedIn={false}
          summary="No jobs assigned yet"
        />
        <EmptyState
          title="Nothing assigned"
          description="Jobs your office assigns to you appear here."
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
