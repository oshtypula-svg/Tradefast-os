import { ApiClientError } from "@tradefast/api-client";
import { can } from "@tradefast/permissions";
import { IMPORT_KIND_LABELS } from "@tradefast/types";
import { EmptyState, PageHeader, Panel, StatTile } from "@tradefast/ui/web";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAccess, getWorkspace, serverApi } from "../../../../lib/workspace";

export const metadata: Metadata = { title: "Import · TradeFast OS" };

/** One import: what came in and which lines were skipped, with why. */
export default async function ImportRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ runId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const [{ runId }, { from }] = await Promise.all([params, searchParams]);
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  const companyId = workspace.current.companyId;
  const access = await getAccess(companyId);
  if (!can(access, "data.import")) {
    return (
      <EmptyState
        title="Imports aren't part of your role"
        description="Ask an owner or office manager."
      />
    );
  }
  let run;
  try {
    run = await (await serverApi()).importRun(companyId, runId);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "import_not_found") notFound();
    throw error;
  }
  const errors = run.errors ?? [];
  return (
    <div className="tf-company-page">
      <p>
        <Link href="/imports">← Imports</Link>
      </p>
      <PageHeader
        title={run.fileName}
        description={`${IMPORT_KIND_LABELS[run.kind]}${run.createdByName ? ` · by ${run.createdByName}` : ""}`}
        actions={
          from === "onboarding" ? (
            <Link href="/onboarding/import" className="tf-btn tf-btn--primary">
              Back to setup
            </Link>
          ) : run.kind === "team_invites" ? (
            <Link href="/team" className="tf-btn tf-btn--secondary">
              Open team
            </Link>
          ) : undefined
        }
      />
      <div className="tf-settings">
        {run.status === "running" && (
          <p className="tf-auth__message tf-auth__message--error" role="alert">
            This import didn&apos;t finish. Running the same file again is safe: rows already
            imported aren&apos;t made twice.
          </p>
        )}
        <div className="dash-kpis">
          <StatTile label="Rows in the file" value={run.totalRows} />
          <StatTile label="Imported" value={run.importedRows} detailTone="success" />
          <StatTile
            label="Skipped"
            value={run.failedRows}
            {...(run.failedRows > 0
              ? { detail: "See why below", detailTone: "warning" as const }
              : {})}
          />
        </div>
        {errors.length > 0 && (
          <Panel title="Skipped lines" flush>
            <ul className="tf-import__error-list" data-testid="import-errors">
              {errors.map((e) => (
                <li key={e.line}>
                  <span className="tf-numeric">Line {e.line}</span>: {e.message}
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
