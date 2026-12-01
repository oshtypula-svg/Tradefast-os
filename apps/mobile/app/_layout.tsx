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
import { LockScreen } from "../src/auth/LockScreen";
import { SessionProvider, useSession } from "../src/auth/session";
import { CompanyProvider, useCompany } from "../src/company/CompanyContext";
import { CompanyUnavailable } from "../src/company/CompanyUnavailable";
import { AppThemeProvider } from "../src/theme";

function ThemedStack() {
  const theme = useTheme();
  const { loading, session, locked } = useSession();
  const company = useCompany();
  const signedIn = Boolean(session);
  // Keep the splash until the saved session and the person's companies are
  // read, so nobody sees the wrong screen flash.
  if (loading) return null;
  if (signedIn && company.loading && company.memberships.length === 0) return null;
  const hasCompany = Boolean(company.current);
  return (
    <>
      <StatusBar style={theme.name === "dark" ? "light" : "dark"} />
      {locked ? (
        <LockScreen />
      ) : signedIn && company.failed && !hasCompany ? (
        <CompanyUnavailable />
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
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="company-setup" />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="(auth)" />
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
