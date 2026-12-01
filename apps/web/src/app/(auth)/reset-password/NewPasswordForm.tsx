"use client";

import { PASSWORD_MIN_LENGTH } from "@tradefast/validation";
import { Button, TextField } from "@tradefast/ui/web";
import { useActionState } from "react";
import { newPasswordAction, type FormState } from "../actions";
import { FormMessage } from "../FormMessage";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(newPasswordAction, {});
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <TextField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        error={state.fields?.["password"]}
      />
      <TextField
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={state.fields?.["confirm"]}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        Save new password
      </Button>
    </form>
  );
}
