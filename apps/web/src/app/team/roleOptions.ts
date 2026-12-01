import type { CustomRoleDefinition } from "@tradefast/permissions";
import { COMPANY_ROLE_LABELS, type CompanyRole } from "@tradefast/types";

export interface RoleOption {
  /** "technician", or "technician:<custom role id>" for a company's own role. */
  value: string;
  label: string;
  disabled?: boolean;
}

/** Built-in roles, each followed by the company's roles made from it. */
export function roleOptions(
  roles: readonly CompanyRole[],
  custom: readonly Pick<CustomRoleDefinition, "id" | "name" | "basedOn">[],
): RoleOption[] {
  return roles.flatMap((r) => [
    { value: r, label: COMPANY_ROLE_LABELS[r] },
    ...custom
      .filter((c) => c.basedOn === r)
      .map((c) => ({ value: `${r}:${c.id}`, label: `${c.name} (${COMPANY_ROLE_LABELS[r]})` })),
  ]);
}

export function roleValue(role: CompanyRole, customRoleId: string | null): string {
  return customRoleId ? `${role}:${customRoleId}` : role;
}
