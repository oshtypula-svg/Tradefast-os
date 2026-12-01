"use client";

import { Button, Select, TextField } from "@tradefast/ui/web";
import { useActionState, useMemo } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { inviteAction } from "./actions";
import { InviteLink } from "./InviteLink";
import type { RoleOption } from "./roleOptions";

/** Invite by email with a role. Only roles the person may give are offered. */
export function InviteForm({ roles }: { roles: RoleOption[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(inviteAction, {});
  // One key per answer from the server: a submit retried after a network
  // failure keeps its key, so it never makes two invites.
  const requestKey = useMemo(() => (state ? crypto.randomUUID() : ""), [state]);
  const done = Boolean(state.values?.["link"]);
  return (
    <form action={action} noValidate className="tf-team__invite">
      <FormMessage state={state} />
      {done && <InviteLink link={state.values?.["link"] ?? ""} />}
      <input type="hidden" name="requestKey" value={requestKey} />
      <div className="tf-team__invite-fields">
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          defaultValue={done ? "" : (state.values?.["email"] ?? "")}
          error={state.fields?.["email"]}
          key={`email-${requestKey}`}
        />
        <Select
          label="Role"
          name="role"
          defaultValue={
            state.values?.["role"] ??
            (roles.some((r) => r.value === "technician") ? "technician" : roles[0]?.value)
          }
          options={roles}
          error={state.fields?.["role"]}
        />
      </div>
      <Button type="submit" loading={pending}>
        Send invite
      </Button>
    </form>
  );
}
