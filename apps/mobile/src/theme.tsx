import { themes, type Theme, type ThemeName } from "@tradefast/ui";
import { ThemeProvider } from "@tradefast/ui/native";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

export type ThemePreference = ThemeName | "system";

interface ThemeChoice {
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  theme: Theme;
}

const ThemeChoiceContext = createContext<ThemeChoice | null>(null);

/**
 * Holds the theme choice (system, light, dark, outdoor). Saving the choice on
 * the device comes with the settings screen; for now it resets on restart.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>("system");
  const theme =
    themes[preference === "system" ? (scheme === "dark" ? "dark" : "light") : preference];
  const value = useMemo(() => ({ preference, setPreference, theme }), [preference, theme]);
  return (
    <ThemeChoiceContext.Provider value={value}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </ThemeChoiceContext.Provider>
  );
}

export function useThemeChoice(): ThemeChoice {
  const ctx = useContext(ThemeChoiceContext);
  if (!ctx) throw new Error("useThemeChoice must be used inside AppThemeProvider");
  return ctx;
}
