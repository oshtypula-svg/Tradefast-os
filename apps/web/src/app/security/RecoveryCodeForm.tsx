"use client";

import { Button, TextField } from "@tradefast/ui/web";
import { useActionState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { redeemRecoveryCodeAction } from "./actions";

/** Signs in with a recovery code when the authenticator app is lost. */
export function RecoveryCodeForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    redeemRecoveryCodeAction,
    {},
  );
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <TextField
        label="Recovery code"
        name="code"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        hint="One of the 10 codes you saved when you turned on two-step sign-in, like ABCDE-FGHJK."
        required
        error={state.fields?.["code"]}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        Use recovery code
      </Button>
    </form>
  );
}
