import { Button, Card, Switch, Text } from "@tradefast/ui/native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { biometricLockEnabled, biometricsAvailable, setBiometricLock } from "./biometric";
import { useSession } from "./session";
import { authFlows } from "./supabase";

/** Who is signed in, the unlock setting, and sign out. */
export function AccountSection() {
  const { session } = useSession();
  const [canLock, setCanLock] = useState(false);
  const [lockOn, setLockOn] = useState(false);

  useEffect(() => {
    void (async () => {
      setCanLock(await biometricsAvailable());
      setLockOn(await biometricLockEnabled());
    })();
  }, []);

  const user = session?.user;
  const name = (user?.user_metadata?.["display_name"] as string | undefined) || user?.email || "";

  return (
    <Card>
      <View style={styles.stack}>
        <View>
          <Text variant="heading">{name}</Text>
          {user?.email && user.email !== name ? <Text color="textMuted">{user.email}</Text> : null}
        </View>
        {canLock ? (
          <Switch
            label="Unlock with Face ID or fingerprint"
            description="Asks every time TradeFast opens."
            value={lockOn}
            onValueChange={async (next: boolean) => {
              if (await setBiometricLock(next)) setLockOn(next);
            }}
          />
        ) : null}
        <Button variant="secondary" fullWidth onPress={() => void authFlows.signOut()}>
          Sign out
        </Button>
        <Button variant="ghost" fullWidth onPress={() => void authFlows.signOut("global")}>
          Sign out on all devices
        </Button>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
