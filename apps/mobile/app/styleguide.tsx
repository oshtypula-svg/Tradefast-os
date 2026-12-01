import { formatQuantity } from "@tradefast/ui";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorState,
  FieldActionBar,
  ListRow,
  Money,
  OfflineBanner,
  Skeleton,
  Switch,
  Text,
  TextField,
  useTheme,
} from "@tradefast/ui/native";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeChoice, type ThemePreference } from "../src/theme";

// Fictional sample data for the style guide only.

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const choices: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "outdoor", label: "Outdoor" },
];

export default function StyleGuide() {
  const { colors } = useTheme();
  const { preference, setPreference } = useThemeChoice();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState(true);
  const [share, setShare] = useState(false);

  return (
    <View role="main" style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}>
        <Text variant="title" accessibilityRole="header">
          Style guide
        </Text>

        <Section title="Theme">
          <View style={styles.wrap}>
            {choices.map((c) => (
              <Button
                key={c.value}
                variant={preference === c.value ? "primary" : "secondary"}
                onPress={() => setPreference(c.value)}
              >
                {c.label}
              </Button>
            ))}
          </View>
        </Section>

        <Section title="Type">
          <Text variant="display">Display</Text>
          <Text variant="title">Title</Text>
          <Text variant="heading">Heading</Text>
          <Text>Body text for job notes and descriptions.</Text>
          <Text variant="label">Label</Text>
          <Text variant="caption" color="textMuted">
            Caption
          </Text>
          <Text numeric>Tabular: $1,111.00 · $9,876.54 · {formatQuantity(2.25, "lb")}</Text>
        </Section>

        <Section title="Buttons">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="danger">Delete photo</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button size="field">Field action (56pt)</Button>
        </Section>

        <Section title="Form fields">
          <TextField
            label="Superheat (°F)"
            placeholder="e.g. 10"
            keyboardType="decimal-pad"
            hint="Measured at the outdoor unit"
          />
          <TextField
            label="Refrigerant added (lb)"
            defaultValue="2."
            error="Enter a weight like 2.5"
          />
          <Checkbox label="Filter replaced" value={filter} onValueChange={setFilter} />
          <Switch
            label="Share arrival time"
            description="Texts the customer when you're on the way"
            value={share}
            onValueChange={setShare}
          />
        </Section>

        <Section title="Status and identity">
          <View style={styles.wrap}>
            <Badge>Draft</Badge>
            <Badge tone="info">En route</Badge>
            <Badge tone="success">Paid</Badge>
            <Badge tone="warning">Waiting on parts</Badge>
            <Badge tone="danger">Overdue</Badge>
          </View>
          <View style={styles.wrap}>
            <Avatar name="Jordan Ellis" size="sm" />
            <Avatar name="Sam Patel" />
            <Avatar name="Maria de la Cruz" size="lg" />
          </View>
        </Section>

        <Section title="Lists and cards">
          <Card padded={false}>
            <ListRow
              leading={<Avatar name="Avery Brooks" />}
              title="No cooling, upstairs unit"
              subtitle="12 Maple Ave · 8:00 to 10:00"
              trailing={<Badge tone="info">Next</Badge>}
              onPress={() => {}}
            />
            <ListRow
              leading={<Avatar name="Harbor Lofts" />}
              title="Unit 4B rough-in"
              subtitle="Inspection Friday"
              trailing={<Money cents={364000} />}
              onPress={() => {}}
            />
          </Card>
        </Section>

        <Section title="Loading, empty, error and offline">
          <Skeleton width="60%" />
          <Skeleton width="90%" />
          <Card>
            <EmptyState title="No jobs today" description="New assignments appear here." />
          </Card>
          <Card>
            <ErrorState
              title="Couldn't load your jobs"
              description="Your saved work is safe. Try again when you have signal."
              action={<Button variant="secondary">Try again</Button>}
            />
          </Card>
          <OfflineBanner pendingChanges={2} />
        </Section>
        <View style={{ height: 96 }} />
      </ScrollView>
      <View style={{ paddingBottom: insets.bottom, backgroundColor: colors.surface }}>
        <FieldActionBar>
          <View style={styles.flex}>
            <Button size="field" variant="secondary" fullWidth>
              Photo
            </Button>
          </View>
          <View style={styles.flex}>
            <Button size="field" fullWidth>
              Complete job
            </Button>
          </View>
        </FieldActionBar>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 32 },
  section: { gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  flex: { flex: 1 },
});
