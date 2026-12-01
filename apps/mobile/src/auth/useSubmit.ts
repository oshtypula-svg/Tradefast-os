import { AuthFlowError } from "@tradefast/api-client";
import { useCallback, useState } from "react";

/** Runs a submit, keeping a busy flag and a friendly form error. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof AuthFlowError ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}
