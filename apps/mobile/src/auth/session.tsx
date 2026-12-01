import type { Session } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import { biometricLockEnabled, unlockWithBiometrics } from "./biometric";
import { supabase } from "./supabase";

interface SessionState {
  /** True until the saved session has been read from secure storage. */
  loading: boolean;
  session: Session | null;
  /** True when Face ID or fingerprint unlock is on and has not passed yet. */
  locked: boolean;
  unlock: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [{ data }, lock] = await Promise.all([
        supabase.auth.getSession(),
        biometricLockEnabled(),
      ]);
      if (!active) return;
      setSession(data.session);
      setLocked(Boolean(data.session) && lock);
      setLoading(false);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    // Lock again when the app comes back from the background.
    const appState = AppState.addEventListener("change", async (state) => {
      if (state === "background" && (await biometricLockEnabled())) setLocked(true);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
      appState.remove();
    };
  }, []);

  const unlock = useCallback(async () => {
    if (await unlockWithBiometrics()) setLocked(false);
  }, []);

  const value = useMemo(
    () => ({ loading, session, locked: locked && Boolean(session), unlock }),
    [loading, session, locked, unlock],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
