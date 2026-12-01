"use client";

import { PASSWORD_MIN_LENGTH } from "@tradefast/validation";
import { Button, TextField } from "@tradefast/ui/web";
import Link from "next/link";
import { useActionState } from "react";
import { signUpAction, type FormState } from "../actions";
import { FormMessage } from "../FormMessage";

export function SignUpForm({ initialEmail = "" }: { initialEmail?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signUpAction, {});
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <TextField
        label="Your name"
        name="displayName"
        autoComplete="name"
        required
        defaultValue={state.values?.["displayName"] ?? ""}
        error={state.fields?.["displayName"]}
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.["email"] ?? initialEmail}
        error={state.fields?.["email"]}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters. A short sentence works well.`}
        error={state.fields?.["password"]}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        Create account
      </Button>
      <p className="tf-auth__lead">
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </form>
  );
}
