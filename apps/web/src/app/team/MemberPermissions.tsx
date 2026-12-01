"use client";

import {
  PERMISSION_DEFS,
  PERMISSION_GROUP_LABELS,
  PERMISSION_GROUPS,
  PERMISSIONS,
  type Permission,
} from "@tradefast/permissions";
import { Badge, Button } from "@tradefast/ui/web";
import { useActionState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { saveOverridesAction } from "./actions";

type Choice = "role" | "grant" | "deny";

/**
 * Per-person permissions on top of the role. "Allow" is only offered for
 * permissions the manager has; "Block" always wins.
 */
export function MemberPermissions({
  membershipId,
  effective,
  overrides,
  mine,
}: {
  membershipId: string;
  effective: string[];
  overrides: { permission: string; effect: "grant" | "deny" }[];
  /** The manager's own permissions. */
  mine: string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveOverridesAction, {});
  const has = new Set(effective);
  const canGive = new Set(mine);
  const current = new Map<string, Choice>(overrides.map((o) => [o.permission, o.effect]));
  return (
    <form action={action} className="tf-team__perms">
      <input type="hidden" name="membershipId" value={membershipId} />
      <p className="tf-security__muted">
        Changes here apply to this person only, on top of their role. Block always wins.
      </p>
      {PERMISSION_GROUPS.map((group) => {
        const perms = PERMISSIONS.filter((p) => PERMISSION_DEFS[p].group === group);
        return (
          <fieldset key={group} className="tf-team__group">
            <legend>{PERMISSION_GROUP_LABELS[group]}</legend>
            {perms.map((p: Permission) => {
              const was = current.get(p) ?? "role";
              const label = PERMISSION_DEFS[p].label;
              return (
                <div key={p} className="tf-team__perm" data-testid={`perm-${p}`}>
                  <span>
                    {label} {has.has(p) ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
                  </span>
                  <input type="hidden" name={`was:${p}`} value={was} />
                  {/* Keyed by the saved value: a form action resets the form, and a
                      new key makes the reset land on what was saved. */}
                  <select
                    key={`${p}-${was}`}
                    name={`p:${p}`}
                    defaultValue={was}
                    className="tf-input tf-select"
                    aria-label={label}
                  >
                    <option value="role">Role default</option>
                    <option value="grant" disabled={!canGive.has(p) && was !== "grant"}>
                      Allow
                    </option>
                    <option value="deny">Block</option>
                  </select>
                </div>
              );
            })}
          </fieldset>
        );
      })}
      <FormMessage state={state} />
      <Button type="submit" loading={pending}>
        Save permissions
      </Button>
    </form>
  );
}
