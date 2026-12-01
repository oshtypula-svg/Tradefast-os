import { createContext, useContext, type ReactNode } from "react";
import { lightTheme, type Theme } from "../tokens/themes";

const ThemeContext = createContext<Theme>(lightTheme);

/** Provides the active theme to every native component below it. */
export function ThemeProvider({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
