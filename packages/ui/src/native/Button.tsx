import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { radius, space, touchTarget } from "../tokens/scale";
import type { Theme } from "../tokens/themes";
import { Text } from "./Text";
import { useTheme } from "./theme";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "lg" | "field";

export interface ButtonProps {
  children: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** `field` is the large, glove-friendly size for technician actions. */
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  fullWidth?: boolean;
  accessibilityHint?: string;
}

function colorsFor(theme: Theme, variant: ButtonVariant) {
  const c = theme.colors;
  switch (variant) {
    case "primary":
      return { bg: c.primary, fg: "onPrimary" as const, border: c.primary };
    case "danger":
      return { bg: c.danger, fg: "background" as const, border: c.danger };
    case "secondary":
      return { bg: c.surface, fg: "text" as const, border: c.borderStrong };
    case "ghost":
      return { bg: "transparent", fg: "text" as const, border: "transparent" };
  }
}

export function Button({
  children,
  onPress,
  variant = "primary",
  size = "md",
  disabled = false,
  loading = false,
  icon,
  fullWidth = false,
  accessibilityHint,
}: ButtonProps) {
  const theme = useTheme();
  const { bg, fg, border } = colorsFor(theme, variant);
  const inactive = disabled || loading;
  const height = size === "md" ? touchTarget.min : touchTarget.field;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={children}
      accessibilityHint={accessibilityHint}
      aria-disabled={inactive}
      aria-busy={loading}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: height,
          paddingHorizontal: size === "md" ? space[4] : space[6],
          backgroundColor: bg,
          borderColor: border,
          borderWidth: theme.borderWidth,
          opacity: inactive ? 0.55 : pressed ? 0.85 : 1,
        },
        fullWidth && styles.full,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={theme.colors[fg]}
            aria-hidden
            importantForAccessibility="no-hide-descendants"
          />
        ) : (
          icon
        )}
        <Text variant={size === "md" ? "label" : "heading"} color={fg} style={styles.label}>
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

export interface IconButtonProps {
  /** Required accessible name. */
  label: string;
  icon: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
}

export function IconButton({ label, icon, onPress, disabled = false }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.icon, { opacity: disabled ? 0.55 : pressed ? 0.7 : 1 }]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  full: { alignSelf: "stretch" },
  content: { flexDirection: "row", alignItems: "center", gap: space[2] },
  label: { fontWeight: "600" },
  icon: {
    width: touchTarget.min,
    height: touchTarget.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
  },
});
