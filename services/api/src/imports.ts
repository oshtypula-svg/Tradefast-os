import type { ImportKind, ImportRowError, ImportRun } from "@tradefast/types";
import { ApiError } from "./http";

/**
 * Import runs (decision 0019), read and written as the signed-in person so
 * the database checks permissions too.
 */
export interface ImportStore {
  /** Starts a run, or returns the caller's earlier run with the same key. */
  start(
    token: string,
    companyId: string,
    input: { kind: ImportKind; fileName: string; totalRows: number },
    requestKey: string,
  ): Promise<ImportRun & { existing: boolean }>;
  finish(
    token: string,
    runId: string,
    result: { imported: number; failed: number; errors: ImportRowError[] },
  ): Promise<ImportRun>;
  list(token: string, companyId: string): Promise<ImportRun[]>;
  get(token: string, companyId: string, runId: string): Promise<ImportRun | null>;
}

interface PostgrestError {
  code?: string;
  message?: string;
}

export function supabaseImportStore(options: {
  url: string;
  publishableKey: string;
  fetch?: typeof fetch;
}): ImportStore {
  const doFetch = options.fetch ?? fetch;
  async function rpc<T>(name: string, token: string, body: unknown): Promise<T> {
    let response: Response;
    try {
      response = await doFetch(`${options.url}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
          apikey: options.publishableKey,
          authorization: `Bearer ${token}`,
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ApiError("upstream_unavailable");
    }
    if (!response.ok) {
      const error = (await response.json().catch(() => ({}))) as PostgrestError;
      if (response.status === 401) throw new ApiError("invalid_token");
      if (error.code === "42501") throw new ApiError("not_allowed");
      if (error.code === "P0002") throw new ApiError("import_not_found");
      if (error.code === "22023") throw new ApiError("idempotency_key_required");
      throw new ApiError("upstream_unavailable");
    }
    return (await response.json()) as T;
  }
  return {
    start: (token, companyId, input, requestKey) =>
      rpc("start_import_run", token, {
        target_company: companyId,
        run_kind: input.kind,
        run_file_name: input.fileName,
        run_total: input.totalRows,
        run_request_key: requestKey,
      }),
    finish: (token, runId, result) =>
      rpc("finish_import_run", token, {
        target_run: runId,
        imported: result.imported,
        failed: result.failed,
        run_errors: result.errors,
      }),
    list: (token, companyId) => rpc("company_imports", token, { target_company: companyId }),
    get: (token, companyId, runId) =>
      rpc("import_run", token, { target_company: companyId, target_run: runId }),
  };
}

/**
 * A request key for one row of a run, so a retried run reuses each row's
 * own key and never makes the same record twice. Shaped as a UUID v4.
 */
export async function rowRequestKey(runKey: string, line: number): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${runKey}:${line}`)),
  );
  const b = digest.slice(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
