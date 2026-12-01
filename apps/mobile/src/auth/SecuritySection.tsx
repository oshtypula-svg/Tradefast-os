import type { SessionInfo } from "@tradefast/types";
import { requiresMfa } from "@tradefast/types";
import { describeDevice } from "@tradefast/ui";
import { Badge, Button, Card, Text } from "@tradefast/ui/native";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api, useCompany } from "../company/CompanyContext";
import { useSession } from "./session";
import { authFlows } from "./supabase";

const when = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** Two-step sign-in status and the devices signed in to the account. */
export function SecuritySection() {
  const { twoStep, refreshTwoStep } = useSession();
  const { memberships } = useCompany();
  const [devices, setDevices] = useState<SessionInfo[] | null>(null);
  const [codesLeft, setCodesLeft] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [sessions, left] = await Promise.all([api.sessions(), api.recoveryCodesLeft()]);
      setDevices(sessions);
      setCodesLeft(left);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  // Reload when More comes back into view, such as after making new codes.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const mustKeep = memberships.some((m) => requiresMfa(m.role));
  const factors = twoStep?.factors ?? [];
  const canRemove = !mustKeep || factors.length > 1;

  return (
    <Card>
      <View style={styles.stack}>
        <View style={styles.row}>
          <Text variant="heading">Two-step sign-in</Text>
          {twoStep?.enabled ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
        </View>
        {factors.map((f) => (
          <View key={f.id} style={styles.row}>
            <Text>{f.name}</Text>
            {canRemove ? (
              <Button
                variant="ghost"
                onPress={async () => {
                  await authFlows.removeTwoStep(f.id).catch(() => undefined);
                  await refreshTwoStep();
                }}
              >
                Remove
              </Button>
            ) : null}
          </View>
        ))}
        {mustKeep ? (
          <Text variant="caption" color="textMuted">
            Owners and accountants must keep two-step sign-in on.
          </Text>
        ) : null}
        <Button variant="secondary" fullWidth onPress={() => router.push("/two-step-add")}>
          {twoStep?.enabled ? "Add another authenticator app" : "Turn on two-step sign-in"}
        </Button>

        {twoStep?.enabled ? (
          <>
            <View style={styles.row}>
              <Text variant="heading">Recovery codes</Text>
              {codesLeft !== null ? (
                <Badge tone={codesLeft > 2 ? "neutral" : "warning"}>{`${codesLeft} left`}</Badge>
              ) : null}
            </View>
            <Text variant="caption" color="textMuted">
              Each code signs you in once if you lose your phone.
            </Text>
            <Button variant="secondary" fullWidth onPress={() => router.push("/recovery-codes")}>
              Make new recovery codes
            </Button>
          </>
        ) : null}

        <Text variant="heading">Signed-in devices</Text>
        {failed ? <Text color="textMuted">Can't load your devices right now.</Text> : null}
        {(devices ?? []).map((d) => (
          <View key={d.id} style={styles.device} testID="session-row">
            <View style={styles.deviceText}>
              <Text>
                {describeDevice(d.userAgent)}
                {d.current ? "  ·  This device" : ""}
              </Text>
              <Text variant="caption" color="textMuted">
                Last active {when.format(new Date(d.lastActiveAt))}
              </Text>
            </View>
            {!d.current ? (
              <Button
                variant="secondary"
                onPress={async () => {
                  await api.revokeSession(d.id).catch(() => undefined);
                  await load();
                }}
              >
                Sign out
              </Button>
            ) : null}
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  device: { flexDirection: "row", alignItems: "center", gap: 8 },
  deviceText: { flex: 1, gap: 2 },
});
