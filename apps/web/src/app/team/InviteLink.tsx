"use client";

import { Button } from "@tradefast/ui/web";
import { useState } from "react";

/** The invite link, to copy into a text message or chat. */
export function InviteLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="tf-team__link">
      <code data-testid="invite-link">{link}</code>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          void navigator.clipboard?.writeText(link).then(() => setCopied(true));
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}
