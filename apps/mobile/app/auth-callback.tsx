import { Button } from "@tradefast/ui/native";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AuthScreen, FormMessage } from "../src/auth/AuthScreen";
import { authFlows } from "../src/auth/supabase";

/**
 * Apple and Google come back here (web build) with a one-time code, which this
 * device swaps for a session. The app then moves on by itself.
 */
export default function AuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!code) {
      setFailed(true);
      return;
    }
    authFlows.exchangeCode(code).catch(() => setFailed(true));
  }, [code]);

  return (
    <AuthScreen title={failed ? "Sign-in didn't finish" : "Signing you in…"}>
      <FormMessage
        error={failed ? "That sign-in option isn't available yet. Use your email instead." : null}
      />
      {failed ? (
        <Button fullWidth onPress={() => router.replace("/sign-in")}>
          Back to sign in
        </Button>
      ) : null}
    </AuthScreen>
  );
}
