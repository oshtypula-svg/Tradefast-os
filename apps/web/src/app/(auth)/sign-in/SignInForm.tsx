"use client";

import { Button, TextField } from "@tradefast/ui/web";
import Link from "next/link";
import { useActionState } from "react";
import { signInAction, type FormState } from "../actions";
import { FormMessage } from "../FormMessage";

const NOTICES: Record<string, FormState> = {
  link: { error: "That link has expired or was already used. Sign in, or request a new link." },
  session: { notice: "You were signed out on this device. Sign in again to continue." },
  provider: { error: "That sign-in option isn't available yet. Use your email instead." },
};

export function SignInForm({ next, reason }: { next: string; reason?: string | undefined }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    signInAction,
    (reason && NOTICES[reason]) || {},
  );
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.["email"] ?? ""}
        error={state.fields?.["email"]}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={state.fields?.["password"]}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        Sign in
      </Button>
      <ul className="tf-auth__links">
        <li>
          <Link href={`/sign-in/code${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`}>
            Email me a sign-in code instead
          </Link>
        </li>
        <li>
          <Link href="/forgot-password">Forgot your password?</Link>
        </li>
        <li>
          New to TradeFast? <Link href="/sign-up">Create an account</Link>
        </li>
      </ul>
    </form>
  );
}
