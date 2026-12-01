"use client";

import type { MembershipStatus } from "@tradefast/types";
import { Button } from "@tradefast/ui/web";
import { useActionState, useState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { setMemberStatusAction } from "./actions";

/** Suspend, reactivate or remove. Removal asks once more before it happens. */
export function MemberStatusForm({
  membershipId,
  name,
  status,
}: {
  membershipId: string;
  name: string;
  status: MembershipStatus;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(setMemberStatusAction, {});
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="tf-team__invite">
      <FormMessage state={state} />
      <p className="tf-security__muted">
        {status === "suspended"
          ? `${name} is suspended and can't use this company. Their records stay.`
          : `Suspending stops ${name} using this company right away, on every device. Their records stay.`}
      </p>
      <span className="tf-team__actions">
        <form action={action}>
          <input type="hidden" name="membershipId" value={membershipId} />
          <input
            type="hidden"
            name="status"
            value={status === "suspended" ? "active" : "suspended"}
          />
          <Button type="submit" variant="secondary" loading={pending}>
            {status === "suspended" ? "Reactivate" : "Suspend"}
          </Button>
        </form>
        {!confirming && (
          <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
            Remove from team
          </Button>
        )}
      </span>
      {confirming && (
        <form
          action={action}
          className="tf-team__confirm"
          role="group"
          aria-label="Confirm removal"
        >
          <input type="hidden" name="membershipId" value={membershipId} />
          <input type="hidden" name="status" value="removed" />
          <input type="hidden" name="confirm" value="yes" />
          <p>
            Remove {name}? They lose access to this company at once and need a new invite to come
            back. Their records and history stay.
          </p>
          <span className="tf-team__actions">
            <Button type="submit" variant="danger" loading={pending}>
              Remove {name}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
              Keep them
            </Button>
          </span>
        </form>
      )}
    </div>
  );
}
