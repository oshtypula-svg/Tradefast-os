import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import "../../screens.css";
import { getSignedInUser } from "../../lib/supabase/server";
import { WorkspaceShell } from "../../WorkspaceShell";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  // The proxy already redirects signed-out visitors; this is the second check.
  const user = await getSignedInUser();
  if (!user) redirect("/sign-in");
  return (
    <WorkspaceShell user={{ name: user.displayName || user.email, email: user.email }}>
      {children}
    </WorkspaceShell>
  );
}
