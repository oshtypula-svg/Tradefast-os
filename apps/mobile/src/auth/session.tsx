import type { Session } from "@supabase/supabase-js";
import type { TwoStepStatus } from "@tradefast/api-client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import { biometricLockEnabled, unlockWithBiometrics } from "./biometric";
import { authFlows, supabase } from "./supabase";

interface SessionState {
  /** True until the saved session has been read from secure storage. */
  loading: boolean;
  session: Session | null;
  /** True when Face ID or fingerprint unlock is on and has not passed yet. */
  locked: boolean;
  unlock: () => Promise<void>;
  /** Two-step sign-in state for this session; null while loading or signed out. */
  twoStep: TwoStepStatus | null;
  refreshTwoStep: () => Promise<void>;
  /**
   * A new password from the reset screen, kept in memory only until two-step
   * sign-in passes, because the password can change only after the app code.
   */
  setPendingPassword: (password: string | null) => void;
  /** Saves a pending new password, if any. Called after two-step sign-in. */
  finishPasswordReset: () => Promise<void>;
  /**
   * Recovery codes to show once, right after two-step sign-in is turned on.
   * An empty list means they are being made. The app waits on this screen
   * until the person says they saved them.
   */
  newRecoveryCodes: string[] | null;
  setNewRecoveryCodes: (codes: string[] | null) => void;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [locked, setLocked] = useState(false);
  const [twoStep, setTwoStep] = useState<TwoStepStatus | null>(null);
  const [newRecoveryCodes, setNewRecoveryCodes] = useState<string[] | null>(null);
  const pendingPassword = useRef<string | null>(null);
  const setPendingPassword = useCallback((password: string | null) => {
    pendingPassword.current = password;
  }, []);
  const finishPasswordReset = useCallback(async () => {
    const password = pendingPassword.current;
    pendingPassword.current = null;
    if (password) await authFlows.updatePassword(password);
  }, []);

  const refreshTwoStep = useCallback(async () => {
    try {
      setTwoStep(await authFlows.twoStepStatus());
    } catch {
      setTwoStep(null);
    }
  }, []);

  // Re-read two-step state whenever the signed-in session changes.
  useEffect(() => {
    if (session) void refreshTwoStep();
    else {
      setTwoStep(null);
      setNewRecoveryCodes(null);
    }
  }, [session, refreshTwoStep]);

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
    () => ({
      loading,
      session,
      locked: locked && Boolean(session),
      unlock,
      twoStep,
      refreshTwoStep,
      setPendingPassword,
      finishPasswordReset,
      newRecoveryCodes,
      setNewRecoveryCodes,
    }),
    [
      loading,
      session,
      locked,
      unlock,
      twoStep,
      refreshTwoStep,
      setPendingPassword,
      finishPasswordReset,
      newRecoveryCodes,
    ],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
