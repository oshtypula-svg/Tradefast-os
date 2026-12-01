import { useState } from "react";
import {
  Pressable,
  Switch as RNSwitch,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { nativeTextStyle } from "../tokens/native";
import { radius, space, touchTarget } from "../tokens/scale";
import { Text } from "./Text";
import { useTheme } from "./theme";

export interface TextFieldProps extends Omit<TextInputProps, "style" | "editable"> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  disabled?: boolean;
}

export function TextField({ label, hint, error, disabled = false, ...rest }: TextFieldProps) {
  const { colors, borderWidth } = useTheme();
  const [focused, setFocused] = useState(false);
  const message = error ?? hint;
  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={message}
        aria-invalid={error ? true : undefined}
        editable={!disabled}
        placeholderTextColor={colors.textMuted}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          nativeTextStyle("body"),
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : focused ? colors.focus : colors.borderStrong,
            borderWidth: error || focused ? borderWidth + 1 : borderWidth,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
        {...rest}
      />
      {message ? (
        <Text variant="caption" color={error ? "danger" : "textMuted"}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

export interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  description?: string;
  disabled?: boolean;
}

/**
 * Platform switch with its label beside it. The switch itself carries the
 * accessible name, so screen readers announce "Share arrival time, switch, off".
 */
export function Switch({
  label,
  value,
  onValueChange,
  description,
  disabled = false,
}: ToggleProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.rowText} importantForAccessibility="no-hide-descendants" aria-hidden>
        <Text>{label}</Text>
        {description ? (
          <Text variant="caption" color="textMuted">
            {description}
          </Text>
        ) : null}
      </View>
      <RNSwitch
        accessibilityLabel={label}
        accessibilityHint={description}
        aria-label={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.borderStrong, true: colors.primary }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

export function Checkbox({
  label,
  value,
  onValueChange,
  disabled = false,
}: Omit<ToggleProps, "description">) {
  const { colors, borderWidth } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      aria-checked={value}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={styles.row}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: value ? colors.primary : colors.borderStrong,
            borderWidth: borderWidth + 1,
            backgroundColor: value ? colors.primary : "transparent",
          },
        ]}
      >
        {value ? (
          <Text color="onPrimary" variant="label" importantForAccessibility="no">
            ✓
          </Text>
        ) : null}
      </View>
      <Text style={styles.rowText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: space[1] },
  input: { minHeight: touchTarget.min, paddingHorizontal: space[3], borderRadius: radius.md },
  row: { flexDirection: "row", alignItems: "center", gap: space[3], minHeight: touchTarget.min },
  rowText: { flex: 1 },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
