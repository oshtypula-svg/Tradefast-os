import {
  Badge,
  Button,
  Card,
  Checkbox,
  FieldActionBar,
  IconButton,
  OfflineBanner,
  Text,
  TextField,
  useTheme,
} from "@tradefast/ui/native";
import { router } from "expo-router";
import { Camera, ChevronLeft, MapPin, NotebookPen, Phone } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/*
 * Technician current-job screen, static design (Phase 01).
 * Customer, address and equipment are fictional sample data. Real readings
 * targets come from verified manufacturer data in later phases; none are
 * shown here so nothing is invented.
 */

const initialChecklist = [
  { id: "thermostat", label: "Thermostat set to cool, calling", done: true },
  { id: "filter", label: "Air filter checked or replaced", done: true },
  { id: "disconnect", label: "Power off at disconnect before opening panel", done: false },
  { id: "capacitor", label: "Capacitor tested", done: false },
  { id: "coil", label: "Outdoor coil inspected", done: false },
];

function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="heading" accessibilityRole="header">
      {children}
    </Text>
  );
}

export default function CurrentJob() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [checklist, setChecklist] = useState(initialChecklist);
  const done = checklist.filter((c) => c.done).length;

  return (
    <View role="main" style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.top, { paddingTop: insets.top + 4, borderBottomColor: colors.border }]}>
        <IconButton
          label="Back to My Work"
          icon={<ChevronLeft color={colors.text} />}
          onPress={() => router.back()}
        />
        <View style={styles.topText}>
          <Text variant="caption" color="textMuted">
            Job 2381 · Service
          </Text>
          <Text variant="label" numeric>
            In progress · 0:42 on site
          </Text>
        </View>
        <Badge tone="info">Sample</Badge>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <OfflineBanner pendingChanges={2} />

        <View style={styles.block}>
          <Text variant="title" accessibilityRole="header">
            No cooling, upstairs unit
          </Text>
          <Text color="textMuted">Dana Whitfield · 12 Maple Ave</Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button variant="secondary" icon={<Phone color={colors.text} size={18} />} fullWidth>
                Call
              </Button>
            </View>
            <View style={styles.flex}>
              <Button variant="secondary" icon={<MapPin color={colors.text} size={18} />} fullWidth>
                Directions
              </Button>
            </View>
          </View>
        </View>

        <Card style={styles.block}>
          <Text variant="label" color="textMuted">
            Customer says
          </Text>
          <Text>
            Upstairs is 82°F with the thermostat at 72°F. Outdoor unit hums but the fan doesn't
            spin.
          </Text>
        </Card>

        <View style={styles.block}>
          <SectionTitle>Equipment</SectionTitle>
          <Card style={styles.block}>
            <View style={styles.between}>
              <Text style={styles.bold}>Split AC, outdoor unit</Text>
              <Badge>Installed 2012</Badge>
            </View>
            <Text variant="label" color="textMuted">
              Sample model · Serial SAMPLE-00123
            </Text>
            <Text variant="label" color="textMuted">
              Last service: Apr 2025, tune-up (no issues noted)
            </Text>
            <Button variant="ghost">View equipment history</Button>
          </Card>
        </View>

        <View style={styles.block}>
          <View style={styles.between}>
            <SectionTitle>Checklist</SectionTitle>
            <Text variant="label" color="textMuted" numeric>
              {done} of {checklist.length}
            </Text>
          </View>
          <Card padded={false} style={styles.list}>
            {checklist.map((c) => (
              <Checkbox
                key={c.id}
                label={c.label}
                value={c.done}
                onValueChange={(v) =>
                  setChecklist((all) => all.map((x) => (x.id === c.id ? { ...x, done: v } : x)))
                }
              />
            ))}
          </Card>
        </View>

        <View style={styles.block}>
          <SectionTitle>Readings</SectionTitle>
          <Text variant="caption" color="textMuted">
            Targets appear here once verified manufacturer data is linked to this equipment.
          </Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label="Suction (psig)" keyboardType="decimal-pad" />
            </View>
            <View style={styles.flex}>
              <TextField label="Liquid (psig)" keyboardType="decimal-pad" />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label="Supply air (°F)" keyboardType="decimal-pad" defaultValue="58" />
            </View>
            <View style={styles.flex}>
              <TextField label="Return air (°F)" keyboardType="decimal-pad" defaultValue="79" />
            </View>
          </View>
        </View>

        <View style={styles.block}>
          <SectionTitle>Photos</SectionTitle>
          <View style={styles.row}>
            {["Before: outdoor unit", "Capacitor", "Add photo"].map((label, i) => (
              <View
                key={label}
                accessible
                accessibilityLabel={label}
                style={[
                  styles.photo,
                  {
                    backgroundColor: i === 2 ? colors.surface : colors.surfaceRaised,
                    borderColor: colors.borderStrong,
                  },
                ]}
              >
                {i === 2 ? <Camera color={colors.textMuted} /> : null}
                <Text variant="caption" color="textMuted" style={styles.center}>
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ height: 24 }} />
      </ScrollView>

      <View style={{ paddingBottom: insets.bottom, backgroundColor: colors.surface }}>
        <FieldActionBar>
          <View style={styles.flex}>
            <Button
              size="field"
              variant="secondary"
              icon={<Camera color={colors.text} size={20} />}
              fullWidth
            >
              Photo
            </Button>
          </View>
          <View style={styles.flex}>
            <Button
              size="field"
              variant="secondary"
              icon={<NotebookPen color={colors.text} size={20} />}
              fullWidth
            >
              Note
            </Button>
          </View>
          <View style={styles.flex2}>
            <Button size="field" fullWidth>
              Complete
            </Button>
          </View>
        </FieldActionBar>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topText: { flex: 1 },
  content: { padding: 16, gap: 24 },
  block: { gap: 8 },
  row: { flexDirection: "row", gap: 8 },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  flex: { flex: 1 },
  flex2: { flex: 1.4 },
  bold: { fontWeight: "600" },
  list: { paddingHorizontal: 12 },
  photo: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    padding: 8,
  },
  center: { textAlign: "center" },
});
