"use client";

import { can, type EffectivePermissions, type Permission } from "@tradefast/permissions";
import { createContext, useContext, type ReactNode } from "react";

const PermissionsContext = createContext<EffectivePermissions | null>(null);

/**
 * What the signed-in person may do in the company in use, loaded on the
 * server for every page. Screens use it to hide what the person can't do;
 * the API and the database still check every request.
 */
export function PermissionsProvider({
  access,
  children,
}: {
  access: EffectivePermissions;
  children: ReactNode;
}) {
  return <PermissionsContext.Provider value={access}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): {
  access: EffectivePermissions | null;
  can: (permission: Permission) => boolean;
} {
  const access = useContext(PermissionsContext);
  return { access, can: (permission) => can(access, permission) };
}
