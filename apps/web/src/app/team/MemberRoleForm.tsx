"use client";

import { RECORD_SCOPE_LABELS, type RecordScope } from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS, type CompanyRole } from "@tradefast/types";
import { Button, Select } from "@tradefast/ui/web";
import { useActionState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { updateMemberAction } from "./actions";

/** A person's role and which records they see. */
export function MemberRoleForm({
  membershipId,
  role,
  recordScope,
  roleRecordScope,
  roles,
}: {
  membershipId: string;
  role: CompanyRole;
  recordScope: RecordScope | null;
  roleRecordScope: RecordScope;
  roles: CompanyRole[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMemberAction, {});
  const options = roles.includes(role) ? roles : [role, ...roles];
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
          options={options.map((r) => ({
            value: r,
            label: COMPANY_ROLE_LABELS[r],
            disabled: !roles.includes(r),
          }))}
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
