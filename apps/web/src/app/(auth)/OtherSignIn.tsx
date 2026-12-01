"use client";

import type { ExtraSignInMethod } from "@tradefast/types";
import { Button } from "@tradefast/ui/web";
import { useEffect, useState } from "react";
import { getPasskey, passkeysSupported } from "../../lib/passkey";
import {
  finishPasskeySignInAction,
  providerSignInAction,
  startPasskeySignInAction,
} from "./other-sign-in-actions";

const FAILED =
  "Your passkey didn't work. Try again, or sign in with your email and password, then add a passkey on the Security page.";

/**
 * Apple, Google and passkey sign-in. Renders nothing until those methods are
 * turned on (decision 0011).
 */
export function OtherSignIn({ methods, next }: { methods: ExtraSignInMethod[]; next: string }) {
  const [canPasskey, setCanPasskey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setCanPasskey(passkeysSupported()), []);

  const providers = methods.filter((m): m is "apple" | "google" => m !== "passkey");
  const showPasskey = methods.includes("passkey") && canPasskey;
  if (providers.length === 0 && !showPasskey) return null;

  const signInWithPasskey = async () => {
    setBusy(true);
    setError(null);
    try {
      const start = await startPasskeySignInAction();
      if (!start.ok) return setError(start.error);
      let credential: unknown;
      try {
        credential = await getPasskey(start.value.options);
      } catch {
        return setError(FAILED);
      }
      const done = await finishPasskeySignInAction(start.value.challengeId, credential);
      if (!done.ok) return setError(done.error);
      window.location.assign(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tf-auth__other" aria-labelledby="tf-other-sign-in">
      <h2 id="tf-other-sign-in" className="tf-auth__divider">
        Or
      </h2>
      {error && (
        <p className="tf-auth__message tf-auth__message--error" role="alert">
          {error}
        </p>
      )}
      {showPasskey && (
        <Button
          variant="secondary"
          fullWidth
          loading={busy}
          onClick={() => void signInWithPasskey()}
        >
          Sign in with a passkey
        </Button>
      )}
      {providers.map((provider) => (
        <form key={provider} action={providerSignInAction}>
          <input type="hidden" name="provider" value={provider} />
          <input type="hidden" name="next" value={next} />
          <Button type="submit" variant="secondary" fullWidth>
            {provider === "apple" ? "Continue with Apple" : "Continue with Google"}
          </Button>
        </form>
      ))}
    </section>
  );
}
