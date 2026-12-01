"use client";

import { Button } from "@tradefast/ui/web";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPasskey, passkeysSupported } from "../../lib/passkey";
import {
  finishPasskeyRegistrationAction,
  startPasskeyRegistrationAction,
} from "../(auth)/other-sign-in-actions";

/** Saves a passkey for this account on this device or a password manager. */
export function AddPasskeyButton() {
  const router = useRouter();
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setSupported(passkeysSupported()), []);

  if (!supported) {
    return <p className="tf-security__muted">This browser can&apos;t save passkeys.</p>;
  }

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const start = await startPasskeyRegistrationAction();
      if (!start.ok) return setError(start.error);
      let credential: unknown;
      try {
        credential = await createPasskey(start.value.options);
      } catch {
        return setError("No passkey was saved. Try again.");
      }
      const done = await finishPasskeyRegistrationAction(start.value.challengeId, credential);
      if (!done.ok) return setError(done.error);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {error && (
        <p className="tf-security__error" role="alert">
          {error}
        </p>
      )}
      <Button variant="secondary" loading={busy} onClick={() => void add()}>
        Add a passkey
      </Button>
    </>
  );
}
