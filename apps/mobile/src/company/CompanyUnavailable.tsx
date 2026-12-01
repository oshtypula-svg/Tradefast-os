import { Button, Text } from "@tradefast/ui/native";
import { authFlows } from "../auth/supabase";
import { AuthScreen } from "../auth/AuthScreen";
import { useCompany } from "./CompanyContext";

/** Shown when the person's companies can't be loaded, for example offline. */
export function CompanyUnavailable() {
  const { refresh, loading } = useCompany();
  return (
    <AuthScreen title="Can't reach TradeFast" lead="Check your connection, then try again.">
      <Text color="textMuted">Your work on this phone is safe.</Text>
      <Button size="lg" fullWidth loading={loading} onPress={() => void refresh()}>
        Try again
      </Button>
      <Button variant="ghost" fullWidth onPress={() => void authFlows.signOut()}>
        Sign out
      </Button>
    </AuthScreen>
  );
}
