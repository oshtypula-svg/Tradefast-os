import { COMPANY_ROLE_LABELS, type CompanyRole } from "@tradefast/types";
import { Text, useTheme } from "@tradefast/ui/native";
import { Pressable, StyleSheet, View } from "react-native";

/** Choose one role. Only the roles this person may give are listed. */
export function RolePicker({
  roles,
  value,
  onChange,
}: {
  roles: CompanyRole[];
  value: CompanyRole;
  onChange: (role: CompanyRole) => void;
}) {
  const { colors, borderWidth } = useTheme();
  return (
    <View role="radiogroup" aria-label="Role" style={styles.group}>
      <Text variant="label">Role</Text>
      <View style={styles.chips}>
        {roles.map((r) => {
          const on = r === value;
          return (
            <Pressable
              key={r}
              role="radio"
              aria-checked={on}
              onPress={() => onChange(r)}
              style={[
                styles.chip,
                {
                  borderWidth,
                  borderColor: on ? colors.primary : colors.borderStrong,
                  backgroundColor: on ? colors.primary : colors.surface,
                },
              ]}
            >
              <Text variant="label" style={{ color: on ? colors.onPrimary : colors.text }}>
                {COMPANY_ROLE_LABELS[r]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: "center" },
});
