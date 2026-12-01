import { StyleSheet, View } from "react-native";
import { space } from "../tokens/scale";
import { Badge } from "./Display";
import { Text } from "./Text";
import { useTheme } from "./theme";

export interface MyWorkHeaderProps {
  firstName: string;
  /** Already formatted for the user's locale, e.g. "Tuesday, December 1". */
  dateLabel: string;
  clockedIn: boolean;
  /** e.g. "3 jobs today". */
  summary?: string;
}

/** Top of the technician's My Work tab: who, when, and clock status. */
export function MyWorkHeader({ firstName, dateLabel, clockedIn, summary }: MyWorkHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrap, { borderBottomColor: colors.border }]}>
      <View style={styles.row}>
        <Text variant="caption" color="textMuted">
          {dateLabel}
        </Text>
        <Badge tone={clockedIn ? "success" : "neutral"}>
          {clockedIn ? "Clocked in" : "Clocked out"}
        </Badge>
      </View>
      <Text variant="title" accessibilityRole="header">
        Hi, {firstName}
      </Text>
      {summary ? <Text color="textMuted">{summary}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space[1],
    paddingHorizontal: space[4],
    paddingBottom: space[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
