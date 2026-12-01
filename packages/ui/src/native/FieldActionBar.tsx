import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { space } from "../tokens/scale";
import { useTheme } from "./theme";

/**
 * Bottom bar of large actions for technicians (clock in, photo, complete).
 * Buttons inside should use size="field" (56pt) for gloved hands.
 */
export function FieldActionBar({ children }: { children: ReactNode }) {
  const { colors, borderWidth } = useTheme();
  return (
    <View
      accessibilityRole="toolbar"
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: borderWidth,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: space[2], padding: space[3] },
});
