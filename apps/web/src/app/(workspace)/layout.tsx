import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import "../../screens.css";
import { getWorkspace } from "../../lib/workspace";
import { WorkspaceShell } from "../../WorkspaceShell";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  // The proxy already redirects signed-out visitors; this is the second check.
  const workspace = await getWorkspace();
  if (!workspace) redirect("/sign-in");
  // Everyone works inside a company; a new account sets one up first.
  if (!workspace.current) redirect("/setup/company");
  const { user, memberships, current } = workspace;
  return (
    <WorkspaceShell
      user={{ name: user.displayName || user.email, email: user.email }}
      memberships={memberships}
      current={current}
    >
      {children}
    </WorkspaceShell>
  );
}
