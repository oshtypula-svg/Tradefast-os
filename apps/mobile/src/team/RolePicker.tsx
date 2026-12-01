import type { CustomRoleDefinition } from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS, type CompanyRole } from "@tradefast/types";
import { Text, useTheme } from "@tradefast/ui/native";
import { Pressable, StyleSheet, View } from "react-native";

export interface RoleChoice {
  role: CompanyRole;
  customRoleId: string | null;
}

/**
 * Choose one role: a built-in role or one of the company's own roles. Only
 * the roles this person may give are listed.
 */
export function RolePicker({
  roles,
  customRoles = [],
  value,
  onChange,
}: {
  roles: CompanyRole[];
  customRoles?: readonly Pick<CustomRoleDefinition, "id" | "name" | "basedOn">[];
  value: RoleChoice;
  onChange: (choice: RoleChoice) => void;
}) {
  const { colors, borderWidth } = useTheme();
  const choices = roles.flatMap((r) => [
    { key: r, role: r, customRoleId: null as string | null, label: COMPANY_ROLE_LABELS[r] },
    ...customRoles
      .filter((c) => c.basedOn === r)
      .map((c) => ({ key: c.id, role: r, customRoleId: c.id as string | null, label: c.name })),
  ]);
  return (
    <View role="radiogroup" aria-label="Role" style={styles.group}>
      <Text variant="label">Role</Text>
      <View style={styles.chips}>
        {choices.map((c) => {
          const on = c.role === value.role && c.customRoleId === value.customRoleId;
          return (
            <Pressable
              key={c.key}
              role="radio"
              aria-checked={on}
              onPress={() => onChange({ role: c.role, customRoleId: c.customRoleId })}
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
                {c.label}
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
