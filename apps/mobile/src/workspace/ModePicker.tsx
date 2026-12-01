import { INTERFACE_MODES, INTERFACE_MODE_LABELS, type InterfaceMode } from "@tradefast/types";
import { Text, useTheme } from "@tradefast/ui/native";
import { Pressable, View } from "react-native";

export type ModeChoice = InterfaceMode | "default";

export const MODE_DETAILS: Record<InterfaceMode, string> = {
  simple: "Only what you need for your work, with a short menu.",
  professional: "Everything your role can use.",
  advanced: "Everything in Professional, with more tools as they arrive.",
};

/** Pick an interface mode, or the role's default. */
export function ModePicker({
  value,
  defaultMode,
  onChange,
}: {
  value: ModeChoice;
  defaultMode: InterfaceMode;
  onChange: (value: ModeChoice) => void;
}) {
  const { colors, borderWidth } = useTheme();
  const options: [ModeChoice, string, string][] = [
    [
      "default",
      `My role's default (${INTERFACE_MODE_LABELS[defaultMode]})`,
      "Changes if your role changes.",
    ],
    ...INTERFACE_MODES.map((m): [ModeChoice, string, string] => [
      m,
      INTERFACE_MODE_LABELS[m],
      MODE_DETAILS[m],
    ]),
  ];
  return (
    <View role="radiogroup" aria-label="Interface mode" style={{ gap: 8 }}>
      <Text variant="label">Interface mode</Text>
      {options.map(([choice, label, detail]) => {
        const on = value === choice;
        return (
          <Pressable
            key={choice}
            role="radio"
            aria-checked={on}
            aria-label={label}
            onPress={() => onChange(choice)}
            style={{
              minHeight: 56,
              padding: 12,
              gap: 2,
              borderRadius: 12,
              borderWidth: on ? 2 : borderWidth,
              borderColor: on ? colors.primary : colors.borderStrong,
              justifyContent: "center",
            }}
          >
            <Text variant="label">{label}</Text>
            <Text color="textMuted">{detail}</Text>
          </Pressable>
        );
      })}
      <Text color="textMuted">
        Your mode only changes how much you see. What you can do is set by your role.
      </Text>
    </View>
  );
}
