import { Badge, Button, Card, ListRow, MyWorkHeader, Text, useTheme } from "@tradefast/ui/native";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { workspaceForRole } from "@tradefast/permissions";
import { useCompany } from "../../src/company/CompanyContext";
import { OnboardingCard } from "../../src/onboarding/OnboardingCard";
import { OverviewHome } from "../../src/workspace/OverviewHome";

// Fictional sample jobs for the Phase 01 static design.
const upcoming = [
  {
    time: "11:30",
    title: "Heat pump maintenance",
    place: "Lopez residence · 418 Cedar Ridge Dr",
    type: "Service",
  },
  {
    time: "2:00",
    title: "Units 4B to 4F trim-out check",
    place: "Harbor Lofts",
    type: "Construction",
  },
];

/** Home: My Work for field roles, the day at a glance for owners and office. */
export default function Home() {
  // The workspace follows the role, known as soon as the companies load.
  const { current } = useCompany();
  const workspace = current ? workspaceForRole(current.role) : "field";
  if (workspace !== "field") return <OverviewHome workspace={workspace} />;
  return <MyWork />;
}

function MyWork() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      role="main"
      testID="home-screen"
      style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 8 }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <MyWorkHeader
          firstName="Avery"
          dateLabel="Tuesday, December 1"
          clockedIn
          summary="3 jobs today · Design preview with sample data"
        />

        <View style={styles.pad}>
          <OnboardingCard />
        </View>

        <View style={styles.pad}>
          <Text variant="label" color="textMuted">
            Current job
          </Text>
          <Card style={styles.current}>
            <View style={styles.between}>
              <Badge tone="info">In progress</Badge>
              <Text variant="label" color="textMuted" numeric>
                8:00 to 10:00
              </Text>
            </View>
            <Text variant="heading">No cooling, upstairs unit</Text>
            <Text color="textMuted">Dana Whitfield · 12 Maple Ave</Text>
            <Button size="field" fullWidth onPress={() => router.push("/job")}>
              Open job
            </Button>
          </Card>
        </View>

        <View style={styles.pad}>
          <Text variant="label" color="textMuted">
            Later today
          </Text>
          <Card padded={false}>
            {upcoming.map((j) => (
              <ListRow
                key={j.time}
                leading={
                  <Text variant="label" numeric style={styles.time}>
                    {j.time}
                  </Text>
                }
                title={j.title}
                subtitle={j.place}
                trailing={<Badge tone={j.type === "Service" ? "info" : "warning"}>{j.type}</Badge>}
                onPress={() => {}}
              />
            ))}
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 20, paddingBottom: 24 },
  pad: { paddingHorizontal: 16, gap: 8 },
  current: { gap: 8 },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  time: { width: 44 },
});
