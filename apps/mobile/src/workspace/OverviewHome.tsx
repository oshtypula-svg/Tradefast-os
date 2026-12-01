import { Badge, Card, ListRow, Text, useTheme } from "@tradefast/ui/native";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePermissions } from "../company/CompanyContext";
import { OnboardingCard } from "../onboarding/OnboardingCard";

// Fictional sample figures for the static design; live numbers arrive with
// the modules that produce them.
const jobs = [
  { time: "8:00", title: "No cooling, upstairs unit", who: "Avery Brooks", status: "In progress" },
  { time: "8:30", title: "Heat pump changeout", who: "Sam Patel", status: "En route" },
  { time: "1:00", title: "Furnace tune-up", who: "Unassigned", status: "Needs tech" },
];

/** Owner and office home on the phone: the day at a glance, by permission. */
export function OverviewHome({ workspace }: { workspace: "owner" | "office" }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { can } = usePermissions();
  return (
    <View
      role="main"
      testID="home-screen"
      style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 16 }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{ gap: 4 }}>
          <Text color="textMuted">Tuesday, December 1</Text>
          <Text variant="title" accessibilityRole="header">
            {workspace === "owner" ? "Your business today" : "Today at the office"}
          </Text>
          <Text color="textMuted">Design preview with sample data</Text>
        </View>
        <OnboardingCard />
        <View style={styles.tiles}>
          {can("money.finances") && (
            <Card style={styles.tile}>
              <Text variant="label" color="textMuted">
                Revenue this month
              </Text>
              <Text variant="heading" numeric>
                $186,420
              </Text>
            </Card>
          )}
          {can("schedule.view") && (
            <Card style={styles.tile}>
              <Text variant="label" color="textMuted">
                Jobs today
              </Text>
              <Text variant="heading" numeric>
                14
              </Text>
            </Card>
          )}
        </View>
        {can("schedule.view") && (
          <View style={{ gap: 8 }}>
            <Text variant="label" color="textMuted">
              Today&apos;s jobs
            </Text>
            <Card padded={false}>
              {jobs.map((j) => (
                <ListRow
                  key={j.time}
                  leading={
                    <Text variant="label" numeric style={{ width: 44 }}>
                      {j.time}
                    </Text>
                  }
                  title={j.title}
                  subtitle={j.who}
                  trailing={
                    <Badge tone={j.who === "Unassigned" ? "danger" : "info"}>{j.status}</Badge>
                  }
                  onPress={() => router.push("/job")}
                />
              ))}
            </Card>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 20, paddingBottom: 24 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { flexGrow: 1, flexBasis: 140, gap: 4 },
});
