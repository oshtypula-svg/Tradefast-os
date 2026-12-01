"use client";

import type { TwoStepSetup } from "@tradefast/api-client";
import { Button, Spinner, TextField } from "@tradefast/ui/web";
import { useActionState, useEffect, useState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { startTwoStepAction, verifyTwoStepAction } from "./actions";

/**
 * Setup shows a QR code and key for an authenticator app, then asks for a
 * code. Verify asks for a code from the app already set up.
 */
export function TwoStepForm({
  mode,
  firstApp = false,
  next = "/",
}: {
  mode: "setup" | "verify";
  /** Turning two-step sign-in on (not adding a backup app): recovery codes follow. */
  firstApp?: boolean;
  /** Where to go after: a same-site path, "security" or "reset". */
  next?: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(verifyTwoStepAction, {});
  const [setup, setSetup] = useState<TwoStepSetup | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "setup") return;
    void startTwoStepAction().then((result) => {
      if ("error" in result) setSetupError(result.error);
      else setSetup(result);
    });
  }, [mode]);

  if (mode === "setup" && !setup) {
    return setupError ? (
      <p className="tf-auth__message tf-auth__message--error" role="alert">
        {setupError}
      </p>
    ) : (
      <p className="tf-two-step__loading" role="status">
        <Spinner size="sm" label="Preparing" /> Preparing your code…
      </p>
    );
  }

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {setup && (
        <div className="tf-two-step__setup">
          <ol className="tf-two-step__steps">
            <li>
              Open an authenticator app on your phone, such as Google Authenticator, 1Password or
              Authy.
            </li>
            <li>Scan this QR code, or type the key below.</li>
            <li>Enter the 6-digit code the app shows.</li>
          </ol>
          <img
            className="tf-two-step__qr"
            src={setup.qrCode}
            width={180}
            height={180}
            alt="QR code for your authenticator app"
          />
          <p className="tf-two-step__key">
            Key: <code data-testid="totp-secret">{setup.secret}</code>
          </p>
        </div>
      )}
      <input type="hidden" name="factorId" value={setup?.factorId ?? ""} />
      <input type="hidden" name="firstApp" value={firstApp ? "1" : "0"} />
      <input type="hidden" name="next" value={next} />
      <TextField
        label="6-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        error={state.fields?.["code"]}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        {setup ? "Turn on two-step sign-in" : "Confirm"}
      </Button>
    </form>
  );
}
