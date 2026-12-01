import type { WorkspaceKind } from "@tradefast/types";

/** How each workspace is described to people. */
export const WORKSPACE_TEXT: Record<WorkspaceKind, { name: string; detail: string }> = {
  owner: {
    name: "Owner workspace",
    detail: "The whole business at a glance: money, sales, jobs and team.",
  },
  office: {
    name: "Office workspace",
    detail: "Today's schedule, customers, estimates and invoices.",
  },
  field: {
    name: "Field workspace",
    detail: "Your jobs for today, your schedule and the tools for the job.",
  },
};
