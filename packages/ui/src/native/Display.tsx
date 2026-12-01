import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type ViewProps } from "react-native";
import { formatMoney, formatQuantity, initials, type MoneyFormatOptions } from "../format";
import { radius, space, touchTarget } from "../tokens/scale";
import type { ThemeColors } from "../tokens/themes";
import { Text } from "./Text";
import { useTheme } from "./theme";

export function Card({ style, padded = true, ...rest }: ViewProps & { padded?: boolean }) {
  const { colors, borderWidth } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, borderWidth },
        padded && styles.padded,
        style,
      ]}
      {...rest}
    />
  );
}

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const toneRole: Record<Tone, keyof ThemeColors> = {
  neutral: "textMuted",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
};

/** Status pill. Text always carries the meaning, color only reinforces it. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: string }) {
  const { colors, borderWidth } = useTheme();
  const role = toneRole[tone];
  return (
    <View style={[styles.badge, { borderColor: colors[role], borderWidth }]}>
      <Text variant="caption" color={role} style={styles.badgeText}>
        {children}
      </Text>
    </View>
  );
}

const avatarSize = { sm: 28, md: 36, lg: 48 } as const;

export function Avatar({ name, size = "md" }: { name: string; size?: keyof typeof avatarSize }) {
  const { colors, borderWidth } = useTheme();
  const d = avatarSize[size];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
      style={[
        styles.avatar,
        {
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundColor: colors.surfaceRaised,
          borderColor: colors.borderStrong,
          borderWidth,
        },
      ]}
    >
      <Text variant={size === "lg" ? "heading" : "label"}>{initials(name)}</Text>
    </View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
}

export function ListRow({ title, subtitle, leading, trailing, onPress }: ListRowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {leading}
      <View style={styles.rowText}>
        <Text variant="body" style={styles.rowTitle}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="label" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
    </>
  );
  const rowStyle = [styles.row, { borderBottomColor: colors.border }];
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [...rowStyle, pressed && { backgroundColor: colors.surfaceRaised }]}
    >
      {content}
    </Pressable>
  );
}

export function Money({
  cents,
  emphasizeNegative = false,
  variant = "body",
  ...options
}: {
  cents: number;
  emphasizeNegative?: boolean;
  variant?: "body" | "heading" | "title";
} & MoneyFormatOptions) {
  return (
    <Text variant={variant} numeric color={emphasizeNegative && cents < 0 ? "danger" : "text"}>
      {formatMoney(cents, options)}
    </Text>
  );
}

export function Quantity({ value, unit }: { value: number; unit?: string }) {
  return <Text numeric>{formatQuantity(value, unit)}</Text>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg },
  padded: { padding: space[4] },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  badgeText: { fontWeight: "600" },
  avatar: { alignItems: "center", justifyContent: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: touchTarget.field,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1 },
  rowTitle: { fontWeight: "500" },
});
