import type { ReactNode } from "react";
import "../../screens.css";
import { WorkspaceShell } from "../../WorkspaceShell";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
