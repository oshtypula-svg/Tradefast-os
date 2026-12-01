import { darkTheme, lightTheme, type Theme } from "@tradefast/ui";
import { useColorScheme } from "react-native";

/**
 * Current theme. Follows the device setting for now; the saved choice
 * (system, light, dark, outdoor) arrives with the settings screen.
 */
export function useTheme(): Theme {
  return useColorScheme() === "dark" ? darkTheme : lightTheme;
}
