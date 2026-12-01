import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { useTheme } from "@tradefast/ui/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { requiresMfa } from "@tradefast/types";
import { LockScreen } from "../src/auth/LockScreen";
import { RecoveryCodesView } from "../src/auth/RecoveryCodesView";
import { TwoStepScreen } from "../src/auth/TwoStepScreen";
import { SessionProvider, useSession } from "../src/auth/session";
import { CompanyProvider, useCompany } from "../src/company/CompanyContext";
import { CompanyUnavailable } from "../src/company/CompanyUnavailable";
import { AppThemeProvider } from "../src/theme";

function ThemedStack() {
  const theme = useTheme();
  const { loading, session, locked, twoStep, newRecoveryCodes, setNewRecoveryCodes } = useSession();
  const company = useCompany();
  const signedIn = Boolean(session);
  // Keep the splash until the saved session and the person's companies are
  // read, so nobody sees the wrong screen flash.
  if (loading) return null;
  if (signedIn && company.loading && company.memberships.length === 0) return null;
  const hasCompany = Boolean(company.current);
  if (signedIn && !twoStep) return null;
  // Anyone with an authenticator app confirms it after signing in; owners and
  // accountants must set one up before working in the company.
  const role = company.current?.role;
  const twoStepNeeded =
    signedIn &&
    twoStep !== null &&
    twoStep.level !== "aal2" &&
    (twoStep.enabled || (role !== undefined && requiresMfa(role)));
  return (
    <>
      <StatusBar style={theme.name === "dark" ? "light" : "dark"} />
      {locked ? (
        <LockScreen />
      ) : signedIn && newRecoveryCodes ? (
        <RecoveryCodesView codes={newRecoveryCodes} onContinue={() => setNewRecoveryCodes(null)} />
      ) : signedIn && company.failed && !hasCompany ? (
        <CompanyUnavailable />
      ) : twoStepNeeded ? (
        <TwoStepScreen
          mode={twoStep?.enabled ? "verify" : "setup"}
          role={role}
          companyName={company.current?.companyName}
          onDone={() => void company.refresh()}
        />
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          {/* Everyone works inside a company; a new account sets one up first. */}
          <Stack.Protected guard={signedIn && hasCompany}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="job" />
            <Stack.Screen name="two-step-add" />
            <Stack.Screen name="recovery-codes" />
            <Stack.Screen name="team" />
            <Stack.Screen name="member/[id]" />
            <Stack.Screen name="setup/services" />
            <Stack.Screen name="setup/team" />
            <Stack.Screen name="setup/settings" />
            <Stack.Screen name="setup/workspace" />
            <Stack.Screen name="setup/import" />
            <Stack.Screen name="interface-mode" />
          </Stack.Protected>
          {/* Invite links open signed in or out. */}
          <Stack.Screen name="invite/[token]" />
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="company-setup" />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="auth-callback" />
          </Stack.Protected>
          {/* Without a company, setup is the only screen a signed-in person can reach. */}
          <Stack.Protected guard={!signedIn || hasCompany}>
            <Stack.Screen name="styleguide" />
          </Stack.Protected>
        </Stack>
      )}
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  // Render nothing until Inter is ready so text never flashes in a fallback
  // font. If loading fails, continue with the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <AppThemeProvider>
      <SessionProvider>
        <CompanyProvider>
          <ThemedStack />
        </CompanyProvider>
      </SessionProvider>
    </AppThemeProvider>
  );
}
