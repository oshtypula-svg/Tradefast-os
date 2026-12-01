"use client";

import { RECORD_SCOPE_LABELS, type RecordScope } from "@tradefast/permissions";
import { Button, Select } from "@tradefast/ui/web";
import { useActionState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { updateMemberAction } from "./actions";
import type { RoleOption } from "./roleOptions";

/** A person's role and which records they see. */
export function MemberRoleForm({
  membershipId,
  role,
  recordScope,
  roleRecordScope,
  roles,
}: {
  membershipId: string;
  /** The person's role as a role option value. */
  role: string;
  recordScope: RecordScope | null;
  roleRecordScope: RecordScope;
  /** Roles the manager may give; the person's current one is added if missing. */
  roles: RoleOption[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMemberAction, {});
  return (
    <form action={action} noValidate className="tf-team__invite">
      <FormMessage state={state} />
      <input type="hidden" name="membershipId" value={membershipId} />
      <div className="tf-team__invite-fields">
        <Select
          key={`role-${state.values?.["role"] ?? role}`}
          label="Role"
          name="role"
          defaultValue={state.values?.["role"] ?? role}
          options={roles}
          error={state.fields?.["role"]}
        />
        <Select
          key={`scope-${state.values?.["recordScope"] ?? recordScope ?? ""}`}
          label="Records they see"
          name="recordScope"
          defaultValue={state.values?.["recordScope"] ?? recordScope ?? ""}
          options={[
            { value: "", label: `Role default (${RECORD_SCOPE_LABELS[roleRecordScope]})` },
            { value: "all", label: RECORD_SCOPE_LABELS.all },
            { value: "assigned", label: RECORD_SCOPE_LABELS.assigned },
          ]}
          error={state.fields?.["recordScope"]}
        />
      </div>
      <Button type="submit" loading={pending}>
        Save role
      </Button>
    </form>
  );
}
