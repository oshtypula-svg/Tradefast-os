"use client";

import { QUICK_CREATE_RULES, type QuickCreateKey } from "@tradefast/permissions";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useDetailsDismiss } from "./useDetailsDismiss";

/** Where each quick-create item opens. Records arrive with their phases. */
export const QUICK_CREATE_HREFS: Record<QuickCreateKey, string> = {
  job: "/jobs",
  estimate: "/estimates",
  customer: "/customers",
  invoice: "/invoices",
  invite: "/team",
};

/** "New" menu in the top bar: only what the person may make. */
export function QuickCreate({ items }: { items: readonly QuickCreateKey[] }) {
  const ref = useDetailsDismiss();
  if (items.length === 0) return null;
  return (
    <details className="tf-account tf-quick-create" ref={ref}>
      <summary className="tf-btn tf-btn--primary tf-btn--sm tf-quick-create__trigger">
        <Plus size={16} aria-hidden />
        <span className="tf-quick-create__label">New</span>
      </summary>
      <div className="tf-account__panel" role="group" aria-label="Create">
        {items.map((key) => (
          <Link
            key={key}
            href={QUICK_CREATE_HREFS[key]}
            className="tf-account__item"
            onClick={() => ref.current?.removeAttribute("open")}
          >
            {QUICK_CREATE_RULES[key].label}
          </Link>
        ))}
      </div>
    </details>
  );
}
