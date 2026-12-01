"use client";

import {
  PERMISSION_DEFS,
  PERMISSION_GROUP_LABELS,
  PERMISSION_GROUPS,
  PERMISSIONS,
  RECORD_SCOPE_LABELS,
  ROLE_TEMPLATES,
  type CustomRoleDefinition,
  type Permission,
} from "@tradefast/permissions";
import { COMPANY_ROLES, COMPANY_ROLE_LABELS, type CompanyRole } from "@tradefast/types";
import { Button, Select, TextField } from "@tradefast/ui/web";
import { bpToInput, minorToInput } from "@tradefast/validation";
import { useActionState, useMemo, useState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { deleteRoleAction, saveRoleAction } from "./actions";

type Base = Exclude<CompanyRole, "owner">;
const BASES = COMPANY_ROLES.filter((r): r is Base => r !== "owner");

/**
 * Make or change a company role. It starts from a built-in role's
 * permissions; the manager can only tick permissions they have.
 */
export function RoleForm({
  role,
  mine,
  memberCount = 0,
}: {
  role?: CustomRoleDefinition;
  /** The manager's own permissions. */
  mine: string[];
  memberCount?: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveRoleAction, {});
  const [base, setBase] = useState<Base>(role?.basedOn ?? "technician");
  const [picked, setPicked] = useState<Set<Permission>>(
    () => new Set(role?.permissions ?? ROLE_TEMPLATES.technician.permissions),
  );
  const requestKey = useMemo(() => (state ? crypto.randomUUID() : ""), [state]);
  const canGive = new Set(mine);
  const v = state.values;

  const changeBase = (next: Base) => {
    setBase(next);
    // A new role starts from the built-in role's permissions.
    if (!role) setPicked(new Set(ROLE_TEMPLATES[next].permissions));
  };
  const toggle = (p: Permission, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(p);
      else next.delete(p);
      return next;
    });

  return (
    <form action={action} noValidate className="tf-team__perms">
      <FormMessage state={state} />
      <input type="hidden" name="roleId" value={role?.id ?? ""} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <input
        type="hidden"
        name="permissions"
        value={JSON.stringify(PERMISSIONS.filter((p) => picked.has(p)))}
      />
      <div className="tf-team__invite-fields">
        <TextField
          label="Role name"
          name="name"
          maxLength={60}
          defaultValue={v?.["name"] ?? role?.name ?? ""}
          error={state.fields?.["name"]}
        />
        {/* Uncontrolled and keyed by the choice: a form action resets the
            form, and the reset must land on the current choice. */}
        <Select
          key={`base-${base}`}
          label="Made from"
          name="basedOn"
          defaultValue={base}
          onChange={(e) => changeBase(e.target.value as Base)}
          options={BASES.map((r) => ({ value: r, label: COMPANY_ROLE_LABELS[r] }))}
          error={state.fields?.["basedOn"]}
          hint={
            memberCount > 0
              ? "People have this role, so it stays with this built-in role."
              : "People given this role keep the built-in role for sign-in rules and seats."
          }
          disabled={memberCount > 0}
        />
      </div>
      {memberCount > 0 && <input type="hidden" name="basedOn" value={base} />}
      <div className="tf-team__invite-fields tf-team__limits">
        <Select
          label="Records they see"
          name="recordScope"
          defaultValue={v?.["recordScope"] ?? role?.recordScope ?? ROLE_TEMPLATES[base].recordScope}
          options={[
            { value: "all", label: RECORD_SCOPE_LABELS.all },
            { value: "assigned", label: RECORD_SCOPE_LABELS.assigned },
          ]}
        />
        <TextField
          label="Spending limit ($)"
          name="spend"
          inputMode="decimal"
          hint="Purchases above this need approval. Blank: no limit."
          defaultValue={v?.["spend"] ?? minorToInput(role?.limits.spendMinor ?? null)}
          error={state.fields?.["spend"]}
        />
        <TextField
          label="Refund limit ($)"
          name="refund"
          inputMode="decimal"
          hint="Blank: no limit."
          defaultValue={v?.["refund"] ?? minorToInput(role?.limits.refundMinor ?? null)}
          error={state.fields?.["refund"]}
        />
        <TextField
          label="Discount limit (%)"
          name="discount"
          inputMode="decimal"
          hint="Blank: no limit."
          defaultValue={v?.["discount"] ?? bpToInput(role?.limits.discountBp ?? null)}
          error={state.fields?.["discount"]}
        />
      </div>
      {PERMISSION_GROUPS.map((group) => (
        <fieldset key={group} className="tf-team__group">
          <legend>{PERMISSION_GROUP_LABELS[group]}</legend>
          {PERMISSIONS.filter((p) => PERMISSION_DEFS[p].group === group).map((p) => {
            const locked = !canGive.has(p) && !picked.has(p);
            return (
              <label key={p} className="tf-team__perm tf-team__check">
                <span>{PERMISSION_DEFS[p].label}</span>
                <input
                  key={`${p}-${picked.has(p)}`}
                  type="checkbox"
                  defaultChecked={picked.has(p)}
                  disabled={locked}
                  onChange={(e) => toggle(p, e.target.checked)}
                />
              </label>
            );
          })}
        </fieldset>
      ))}
      <Button type="submit" loading={pending}>
        {role ? "Save role" : "Make role"}
      </Button>
    </form>
  );
}

/** Delete a role, after one more click. */
export function DeleteRole({
  role,
  memberCount,
}: {
  role: CustomRoleDefinition;
  memberCount: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteRoleAction, {});
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="tf-team__invite">
      <FormMessage state={state} />
      {confirming ? (
        <form action={action} className="tf-team__confirm" aria-label="Confirm deleting the role">
          <input type="hidden" name="roleId" value={role.id} />
          <input type="hidden" name="confirm" value="yes" />
          <p>
            Delete {role.name}?{" "}
            {memberCount > 0
              ? `${memberCount === 1 ? "1 person" : `${memberCount} people`} with it go back to ${COMPANY_ROLE_LABELS[role.basedOn]} permissions.`
              : "Nobody has it."}
          </p>
          <span className="tf-team__actions">
            <Button type="submit" variant="danger" loading={pending}>
              {`Delete ${role.name}`}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
          </span>
        </form>
      ) : (
        <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
          Delete role
        </Button>
      )}
    </div>
  );
}
