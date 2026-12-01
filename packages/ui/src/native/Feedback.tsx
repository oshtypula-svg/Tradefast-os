import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View, type DimensionValue } from "react-native";
import { radius, space } from "../tokens/scale";
import { Text } from "./Text";
import { useTheme } from "./theme";

export function Spinner({ label = "Loading" }: { label?: string }) {
  const { colors } = useTheme();
  return <ActivityIndicator accessibilityLabel={label} color={colors.primary} />;
}

export function Skeleton({
  width = "100%",
  height = 16,
}: {
  width?: DimensionValue;
  height?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ width, height, borderRadius: radius.sm, backgroundColor: colors.border }}
    />
  );
}

interface StateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: StateProps) {
  return (
    <View style={styles.state}>
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      {description ? (
        <Text color="textMuted" style={styles.center}>
          {description}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

export function ErrorState({ title, description, action }: StateProps) {
  return (
    <View style={styles.state} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Text variant="heading" color="danger" style={styles.center}>
        {title}
      </Text>
      {description ? (
        <Text color="textMuted" style={styles.center}>
          {description}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

/** Offline notice. Field work keeps going; changes are saved on the device. */
export function OfflineBanner({
  pendingChanges = 0,
  action,
}: {
  pendingChanges?: number;
  action?: ReactNode;
}) {
  const { colors, borderWidth } = useTheme();
  const pending =
    pendingChanges === 0
      ? "Changes you make are saved on this device."
      : `${pendingChanges} ${pendingChanges === 1 ? "change is" : "changes are"} saved on this device and will sync when you're back online.`;
  return (
    <View
      accessibilityLiveRegion="polite"
      aria-live="polite"
      style={[
        styles.offline,
        { borderColor: colors.warning, borderWidth, backgroundColor: colors.surface },
      ]}
    >
      <Text variant="label" color="warning" style={styles.bold}>
        You're offline.
      </Text>
      <Text variant="label" style={styles.flex}>
        {pending}
      </Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  state: {
    alignItems: "center",
    gap: space[2],
    paddingVertical: space[8],
    paddingHorizontal: space[4],
  },
  center: { textAlign: "center" },
  offline: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space[2],
    padding: space[3],
    borderRadius: radius.md,
  },
  bold: { fontWeight: "700" },
  flex: { flexShrink: 1 },
});
