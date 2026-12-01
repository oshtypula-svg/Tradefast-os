import { Button } from "@tradefast/ui/native";
import { useEffect } from "react";
import { authFlows } from "./supabase";
import { AuthScreen } from "./AuthScreen";
import { useSession } from "./session";

/** Shown instead of the app while Face ID or fingerprint unlock is on and pending. */
export function LockScreen() {
  const { unlock } = useSession();
  useEffect(() => {
    void unlock();
  }, [unlock]);
  return (
    <AuthScreen
      title="TradeFast is locked"
      lead="Unlock with Face ID, fingerprint or your device passcode."
    >
      <Button size="lg" fullWidth onPress={() => void unlock()}>
        Unlock
      </Button>
      <Button size="lg" variant="secondary" fullWidth onPress={() => void authFlows.signOut()}>
        Sign out instead
      </Button>
    </AuthScreen>
  );
}
