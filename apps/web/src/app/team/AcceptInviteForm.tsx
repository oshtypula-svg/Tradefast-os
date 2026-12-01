"use client";

import { Button } from "@tradefast/ui/web";
import { useActionState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { acceptInviteAction } from "./actions";

export function AcceptInviteForm({ token, companyName }: { token: string; companyName: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(acceptInviteAction, {});
  return (
    <form action={action}>
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        Join {companyName}
      </Button>
    </form>
  );
}
