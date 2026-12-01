"use client";

import { Button, TextField } from "@tradefast/ui/web";
import Link from "next/link";
import { useActionState } from "react";
import { sendCodeAction, verifyCodeAction, type FormState } from "../../actions";
import { FormMessage } from "../../FormMessage";

/** Two steps on one page: ask for the code, then enter it. */
export function CodeForm({
  next,
  initialEmail,
  startOnCode = false,
}: {
  next: string;
  initialEmail: string;
  /** Skip asking for the code, because it was already sent (new accounts). */
  startOnCode?: boolean;
}) {
  const [sent, send, sending] = useActionState<FormState, FormData>(sendCodeAction, {
    values: { email: initialEmail },
  });
  const [verified, verify, verifying] = useActionState<FormState, FormData>(verifyCodeAction, {});
  const onCodeStep =
    (startOnCode && Boolean(initialEmail)) ||
    sent.values?.["step"] === "code" ||
    verified.values?.["step"] === "code";
  const email = verified.values?.["email"] ?? sent.values?.["email"] ?? "";

  if (!onCodeStep) {
    return (
      <form action={send} noValidate>
        <FormMessage state={sent} />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={email}
          error={sent.fields?.["email"]}
        />
        <Button type="submit" size="lg" fullWidth loading={sending}>
          Email me a code
        </Button>
        <p className="tf-auth__lead">
          <Link href="/sign-in">Sign in with a password</Link>
        </p>
      </form>
    );
  }

  return (
    <form action={verify} noValidate>
      <FormMessage state={verified.error ? verified : sent} />
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="next" value={next} />
      <TextField
        label="6-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        error={verified.fields?.["code"]}
      />
      <Button type="submit" size="lg" fullWidth loading={verifying}>
        Sign in
      </Button>
      <p className="tf-auth__lead">The code expires in 15 minutes.</p>
    </form>
  );
}
