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
import { AppThemeProvider } from "../src/theme";

function ThemedStack() {
  const theme = useTheme();
  const { loading, session, locked } = useSession();
  // Keep the splash until the saved session is read, so signed-in people
  // never see the sign-in screen flash.
  if (loading) return null;
  return (
    <>
      <StatusBar style={theme.name === "dark" ? "light" : "dark"} />
      {locked ? (
        <LockScreen />
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.colors.background },
          }}
        >
          <Stack.Protected guard={Boolean(session)}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="job" />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Screen name="styleguide" />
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
        <ThemedStack />
      </SessionProvider>
    </AppThemeProvider>
  );
}
