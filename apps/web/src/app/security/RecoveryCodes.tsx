"use client";

import { Button, Spinner } from "@tradefast/ui/web";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createRecoveryCodesAction } from "./actions";

/**
 * Makes a new set of recovery codes and shows them once. Opening this page
 * again replaces them, so the old set stops working.
 */
export function RecoveryCodes({ continueTo }: { continueTo: string }) {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void createRecoveryCodesAction().then((result) => {
      if ("error" in result) setError(result.error);
      else setCodes(result.codes);
    });
  }, []);

  if (error) {
    return (
      <p className="tf-auth__message tf-auth__message--error" role="alert">
        {error}
      </p>
    );
  }
  if (!codes) {
    return (
      <p className="tf-two-step__loading" role="status">
        <Spinner size="sm" label="Preparing" /> Making your codes…
      </p>
    );
  }

  const asText = `TradeFast recovery codes\n\n${codes.join("\n")}\n\nEach code works once.\n`;
  return (
    <div className="tf-recovery">
      <ol className="tf-recovery__codes" data-testid="recovery-codes">
        {codes.map((c) => (
          <li key={c}>
            <code>{c}</code>
          </li>
        ))}
      </ol>
      <div className="tf-recovery__actions">
        <Button
          variant="secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(asText).then(() => setCopied(true));
          }}
        >
          {copied ? "Copied" : "Copy codes"}
        </Button>
        <a
          className="tf-recovery__download"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(asText)}`}
          download="tradefast-recovery-codes.txt"
        >
          Download as a text file
        </a>
      </div>
      <Link
        className="tf-btn tf-btn--primary tf-btn--lg tf-btn--full tf-recovery__continue"
        href={continueTo}
      >
        I saved my codes, continue
      </Link>
    </div>
  );
}
