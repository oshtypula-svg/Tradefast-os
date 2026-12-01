import { COMPANY_ROLE_LABELS } from "@tradefast/types";
import { Button, Card, ListRow, Text } from "@tradefast/ui/native";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useCompany } from "./CompanyContext";

/** The company in use, the others to switch to, and adding one. */
export function CompanySection() {
  const { current, memberships, switchTo, access } = useCompany();
  if (!current) return null;
  const others = memberships.filter((m) => m.companyId !== current.companyId);
  return (
    <Card>
      <View style={styles.stack}>
        <View>
          <Text variant="label" color="textMuted">
            Company
          </Text>
          <Text variant="heading">{current.companyName}</Text>
          <Text color="textMuted" testID="company-role">
            {access?.customRoleName ?? COMPANY_ROLE_LABELS[current.role]}
          </Text>
        </View>
        {others.length > 0 ? (
          <View>
            <Text variant="label" color="textMuted">
              Switch company
            </Text>
            {others.map((m) => (
              <ListRow
                key={m.companyId}
                title={m.companyName}
                subtitle={COMPANY_ROLE_LABELS[m.role]}
                onPress={() => void switchTo(m.companyId)}
              />
            ))}
          </View>
        ) : null}
        <Button variant="secondary" fullWidth onPress={() => router.push("/company-setup")}>
          Add a company
        </Button>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
