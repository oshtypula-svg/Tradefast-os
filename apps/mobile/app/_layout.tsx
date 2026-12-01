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
import { AppThemeProvider } from "../src/theme";

function ThemedStack() {
  const theme = useTheme();
  return (
    <>
      <StatusBar style={theme.name === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      />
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
      <ThemedStack />
    </AppThemeProvider>
  );
}
