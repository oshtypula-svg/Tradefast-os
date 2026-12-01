"use client";

import { COMPANY_ROLE_LABELS, type TeamInvite } from "@tradefast/types";
import { Button } from "@tradefast/ui/web";
import { useActionState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { cancelInviteAction, resendInviteAction } from "./actions";
import { InviteLink } from "./InviteLink";

const day = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

/** One open invite, with send again and cancel. */
export function InviteRow({
  invite,
  canInvite,
  roleName,
}: {
  invite: TeamInvite;
  canInvite: boolean;
  /** The custom role's name, when the invite has one. */
  roleName?: string | undefined;
}) {
  const [state, resend, pending] = useActionState<FormState, FormData>(resendInviteAction, {});
  const expired = new Date(invite.expiresAt).getTime() <= Date.now();
  return (
    <li className="tf-security__row tf-team__row" data-testid="invite-row">
      <span>
        <strong>{invite.email}</strong>
        <br />
        <span className="tf-security__muted">
          {roleName ?? COMPANY_ROLE_LABELS[invite.role]} ·{" "}
          {expired ? "Expired" : `Expires ${day.format(new Date(invite.expiresAt))}`}
        </span>
        <FormMessage state={state} />
        {state.values?.["link"] && <InviteLink link={state.values["link"]} />}
      </span>
      {canInvite && (
        <span className="tf-team__actions">
          <form action={resend}>
            <input type="hidden" name="id" value={invite.id} />
            <Button type="submit" variant="secondary" size="sm" loading={pending}>
              Send again
            </Button>
          </form>
          <form action={cancelInviteAction}>
            <input type="hidden" name="id" value={invite.id} />
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              aria-label={`Cancel invite to ${invite.email}`}
            >
              Cancel invite
            </Button>
          </form>
        </span>
      )}
    </li>
  );
}
