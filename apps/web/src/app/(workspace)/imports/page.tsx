import { can } from "@tradefast/permissions";
import { IMPORT_KIND_LABELS } from "@tradefast/types";
import { Badge, DataTable, EmptyState, PageHeader } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccess, getWorkspace, serverApi } from "../../../lib/workspace";

export const metadata: Metadata = { title: "Imports · TradeFast OS" };

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );

/** Import history, newest first. */
export default async function ImportsPage() {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const access = await getAccess(companyId);
  if (!can(access, "data.import")) {
    return (
      <div className="tf-company-page">
        <PageHeader title="Imports" />
        <EmptyState
          title="Imports aren't part of your role"
          description="Ask an owner or office manager to import data."
        />
      </div>
    );
  }
  const runs = await (await serverApi()).imports(companyId);
  return (
    <div className="tf-company-page">
      <PageHeader
        title="Imports"
        description="Bring in data from a CSV file. Customers, equipment and pricebooks join as those areas are built."
        actions={
          can(access, "team.invite") ? (
            <Link href="/imports/new" className="tf-btn tf-btn--primary">
              Import team invites
            </Link>
          ) : undefined
        }
      />
      {runs.length === 0 ? (
        <EmptyState title="No imports yet" description="Imports you run are listed here." />
      ) : (
        <DataTable
          caption="Imports"
          rows={runs}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "file",
              header: "File",
              cell: (r) => <Link href={`/imports/${r.id}`}>{r.fileName}</Link>,
            },
            { key: "kind", header: "Type", cell: (r) => IMPORT_KIND_LABELS[r.kind] },
            { key: "when", header: "When", cell: (r) => when(r.createdAt) },
            { key: "by", header: "By", cell: (r) => r.createdByName ?? "Someone" },
            {
              key: "result",
              header: "Result",
              cell: (r) =>
                r.status === "running" ? (
                  <Badge tone="warning">Didn&apos;t finish</Badge>
                ) : (
                  <span className="tf-numeric">
                    {r.importedRows} imported
                    {r.failedRows > 0 ? `, ${r.failedRows} skipped` : ""}
                  </span>
                ),
            },
          ]}
        />
      )}
    </div>
  );
}
