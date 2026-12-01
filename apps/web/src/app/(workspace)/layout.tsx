import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import "../../screens.css";
import { requiresMfa } from "@tradefast/types";
import { getAccess, getPreferences, getTwoStep, getWorkspace } from "../../lib/workspace";
import { PermissionsProvider } from "../../PermissionsProvider";
import { WorkspaceShell } from "../../WorkspaceShell";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  // The proxy already redirects signed-out visitors; this is the second check.
  const workspace = await getWorkspace();
  if (!workspace) redirect("/auth/signed-out");
  // Everyone works inside a company; a new account sets one up first.
  if (!workspace.current) redirect("/setup/company");
  // Anyone with an authenticator app confirms it after signing in; owners and
  // accountants must set one up before working in the company.
  const twoStep = await getTwoStep();
  if (twoStep.level !== "aal2" && (twoStep.enabled || requiresMfa(workspace.current.role))) {
    redirect("/two-step");
  }
  const { user, memberships, current } = workspace;
  const [access, preferences] = await Promise.all([
    getAccess(current.companyId),
    getPreferences(current.companyId),
  ]);
  return (
    <PermissionsProvider access={access}>
      <WorkspaceShell
        user={{ name: user.displayName || user.email, email: user.email }}
        memberships={memberships}
        current={current}
        preferences={preferences}
      >
        {children}
      </WorkspaceShell>
    </PermissionsProvider>
  );
}
