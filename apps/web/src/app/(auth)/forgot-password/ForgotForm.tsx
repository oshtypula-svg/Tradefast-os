"use client";

import { Button, TextField } from "@tradefast/ui/web";
import Link from "next/link";
import { useActionState } from "react";
import { requestResetAction, type FormState } from "../actions";
import { FormMessage } from "../FormMessage";

export function ForgotForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestResetAction, {});
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.["email"] ?? ""}
        error={state.fields?.["email"]}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        Send reset link
      </Button>
      <p className="tf-auth__lead">
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </form>
  );
}
