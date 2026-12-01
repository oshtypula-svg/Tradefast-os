"use client";

import { IMPORT_KIND_LABELS, type ImportKind } from "@tradefast/types";
import { Badge, Button, Select } from "@tradefast/ui/web";
import {
  CsvError,
  IMPORT_FIELDS,
  IMPORT_SAMPLES,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  checkImportRows,
  guessMapping,
  mapRows,
  mappingErrors,
  parseCsv,
  rowErrors,
  type CsvTable,
  type ImportMapping,
  type RoleChoiceSource,
} from "@tradefast/validation";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { runImportAction } from "./actions";

const PREVIEW_ROWS = 10;

function newKey(): string {
  return crypto.randomUUID();
}

/**
 * Upload, map, preview, import. The file is read in the browser and never
 * uploaded as a file; only the mapped rows are sent, and the server checks
 * every row again.
 */
export function ImportWizard({
  kind,
  customRoles,
  returnTo,
}: {
  kind: ImportKind;
  customRoles: RoleChoiceSource[];
  returnTo?: string;
}) {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState<CsvTable | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [mapping, setMapping] = useState<ImportMapping>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // One key per file chosen: retries of the same import run it once.
  const [requestKey, setRequestKey] = useState(newKey);
  const fields = IMPORT_FIELDS[kind];

  const onFile = async (file: File | undefined) => {
    setFileError(null);
    setSubmitError(null);
    setTable(null);
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setFileError("That file is over 1 MB. Split it into smaller files.");
      return;
    }
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.rows.length === 0) throw new CsvError("The file has a header but no rows.");
      if (parsed.rows.length > MAX_IMPORT_ROWS[kind]) {
        throw new CsvError(
          `The file has ${parsed.rows.length} rows. Import ${MAX_IMPORT_ROWS[kind]} or fewer at a time.`,
        );
      }
      setFileName(file.name.slice(0, 200));
      setTable(parsed);
      setMapping(guessMapping(kind, parsed.headers));
      setRequestKey(newKey());
    } catch (error) {
      setFileError(error instanceof CsvError ? error.message : "We couldn't read that file.");
    }
  };

  const problems = useMemo(() => mappingErrors(kind, mapping), [kind, mapping]);
  const mapped = useMemo(
    () => (table && Object.keys(problems).length === 0 ? mapRows(kind, table, mapping) : null),
    [kind, table, mapping, problems],
  );
  const checked = useMemo(
    () => (mapped ? checkImportRows(kind, mapped, { customRoles }) : null),
    [mapped, customRoles],
  );
  const errors = checked ? rowErrors(checked) : [];
  const ready = checked ? checked.length - errors.length : 0;

  const submit = () => {
    if (!mapped) return;
    setSubmitError(null);
    startTransition(async () => {
      const result = await runImportAction({ kind, fileName, rows: mapped }, requestKey);
      if ("error" in result) setSubmitError(result.error);
      else router.push(`/imports/${result.id}${returnTo ? `?from=${returnTo}` : ""}`);
    });
  };

  const sampleHref = `data:text/csv;charset=utf-8,${encodeURIComponent(IMPORT_SAMPLES[kind])}`;

  return (
    <div className="tf-import">
      <section className="tf-import__step" aria-labelledby="import-file">
        <h2 id="import-file" className="tf-import__title">
          1. Choose a CSV file
        </h2>
        <p className="tf-field__hint">
          {fields.map((f) => f.label).join(" and ")} columns, one{" "}
          {IMPORT_KIND_LABELS[kind].toLowerCase().replace(/s$/, "")} per row. Up to{" "}
          {MAX_IMPORT_ROWS[kind]} rows.{" "}
          <a href={sampleHref} download={`${kind.replace("_", "-")}-sample.csv`}>
            Download a sample file
          </a>
        </p>
        <label className="tf-field__label" htmlFor="import-file-input">
          CSV file
        </label>
        <input
          id="import-file-input"
          className="tf-import__file"
          type="file"
          accept=".csv,text/csv"
          aria-describedby={fileError ? "import-file-error" : undefined}
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        {fileError && (
          <p id="import-file-error" className="tf-field__error" role="alert">
            {fileError}
          </p>
        )}
      </section>

      {table && (
        <section className="tf-import__step" aria-labelledby="import-map">
          <h2 id="import-map" className="tf-import__title">
            2. Match the columns
          </h2>
          <p className="tf-field__hint">
            {fileName}: {table.rows.length} {table.rows.length === 1 ? "row" : "rows"}.
          </p>
          <div className="tf-import__mapping">
            {fields.map((field) => (
              <Select
                key={field.key}
                label={field.label}
                hint={field.hint}
                error={problems[field.key]}
                value={String(mapping[field.key] ?? -1)}
                onChange={(e) => setMapping((m) => ({ ...m, [field.key]: Number(e.target.value) }))}
                options={[
                  { value: "-1", label: "Not in this file" },
                  ...table.headers.map((h, i) => ({
                    value: String(i),
                    label: h || `Column ${i + 1}`,
                  })),
                ]}
              />
            ))}
          </div>
        </section>
      )}

      {checked && (
        <section className="tf-import__step" aria-labelledby="import-preview">
          <h2 id="import-preview" className="tf-import__title">
            3. Check and import
          </h2>
          <p role="status" data-testid="import-summary">
            {ready} {ready === 1 ? "row is" : "rows are"} ready.{" "}
            {errors.length > 0 &&
              `${errors.length} ${errors.length === 1 ? "row has a problem and" : "rows have problems and"} will be skipped.`}
          </p>
          <div className="tf-table-wrap" role="region" aria-label="Preview" tabIndex={0}>
            <table className="tf-table">
              <caption className="tf-visually-hidden">
                First {Math.min(PREVIEW_ROWS, checked.length)} rows
              </caption>
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  {fields.map((f) => (
                    <th key={f.key} scope="col">
                      {f.label}
                    </th>
                  ))}
                  <th scope="col">Check</th>
                </tr>
              </thead>
              <tbody>
                {checked.slice(0, PREVIEW_ROWS).map((c, i) => (
                  <tr key={c.line}>
                    <td className="tf-numeric">{c.line}</td>
                    {fields.map((f) => (
                      <td key={f.key}>{mapped?.[i]?.[f.key]}</td>
                    ))}
                    <td>
                      {"error" in c ? (
                        <Badge tone="danger">{c.error}</Badge>
                      ) : (
                        <Badge tone="success">Ready</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {errors.length > 0 && (
            <details className="tf-import__errors">
              <summary>All problems ({errors.length})</summary>
              <ul>
                {errors.slice(0, 200).map((e) => (
                  <li key={e.line}>
                    Line {e.line}: {e.message}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {submitError && (
            <p className="tf-auth__message tf-auth__message--error" role="alert">
              {submitError}
            </p>
          )}
          <Button onClick={submit} loading={pending} disabled={ready === 0}>
            {ready === 0 ? "Nothing to import" : `Import ${ready} ${ready === 1 ? "row" : "rows"}`}
          </Button>
        </section>
      )}
    </div>
  );
}
