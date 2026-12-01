import { Card, ListRow, Text, useTheme } from "@tradefast/ui/native";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccountSection } from "../../src/auth/AccountSection";
import { SecuritySection } from "../../src/auth/SecuritySection";
import { CompanySection } from "../../src/company/CompanySection";

const later: { title: string; subtitle: string }[] = [
  { title: "Estimates", subtitle: "Phase 05" },
  { title: "Invoices", subtitle: "Phase 08" },
  { title: "Time sheet", subtitle: "Phase 09" },
  { title: "Truck stock", subtitle: "Phase 11" },
  { title: "HVAC assistant", subtitle: "Phase 14" },
  { title: "Calculators", subtitle: "Phase 15" },
  { title: "Settings", subtitle: "Phase 03" },
];

export default function More() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      role="main"
      style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 16 }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="title" accessibilityRole="header">
          More
        </Text>
        <CompanySection />
        <AccountSection />
        <SecuritySection />
        <Card padded={false}>
          <ListRow
            title="Style guide"
            subtitle="Components and themes"
            onPress={() => router.push("/styleguide")}
          />
        </Card>
        <Text variant="label" color="textMuted">
          Coming in later phases
        </Text>
        <Card padded={false}>
          {later.map((item) => (
            <ListRow key={item.title} title={item.title} subtitle={item.subtitle} />
          ))}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 }, content: { padding: 16, gap: 16 } });
