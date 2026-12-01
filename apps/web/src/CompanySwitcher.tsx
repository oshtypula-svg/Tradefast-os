"use client";

import { COMPANY_ROLE_LABELS, type Membership } from "@tradefast/types";
import { Building2, Check, ChevronsUpDown, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { switchCompanyAction } from "./app/company/actions";
import { useDetailsDismiss } from "./useDetailsDismiss";

/** Shows the company in use and lets a person in several companies switch. */
export function CompanySwitcher({
  memberships,
  current,
}: {
  memberships: Membership[];
  current: Membership;
}) {
  const ref = useDetailsDismiss();
  return (
    <details className="tf-account tf-company-switcher" ref={ref}>
      <summary className="tf-company-switcher__trigger">
        <Building2 size={16} aria-hidden />
        <span className="tf-company-switcher__name">{current.companyName}</span>
        <span className="tf-visually-hidden">, switch company</span>
        <ChevronsUpDown size={16} aria-hidden />
      </summary>
      <div className="tf-account__panel">
        <p className="tf-company-switcher__heading">Your companies</p>
        {memberships.map((m) => {
          const active = m.companyId === current.companyId;
          return (
            <form key={m.companyId} action={switchCompanyAction}>
              <input type="hidden" name="companyId" value={m.companyId} />
              <button
                type="submit"
                className="tf-account__item"
                aria-current={active ? "true" : undefined}
              >
                {active ? <Check size={16} aria-hidden /> : <span style={{ width: 16 }} />}
                <span>{m.companyName}</span>
                <span className="tf-company-switcher__role">{COMPANY_ROLE_LABELS[m.role]}</span>
              </button>
            </form>
          );
        })}
        <hr className="tf-company-switcher__divider" />
        <Link href="/company" className="tf-account__item">
          <Settings size={16} aria-hidden />
          Company profile
        </Link>
        <Link href="/setup/company" className="tf-account__item">
          <Plus size={16} aria-hidden />
          Add a company
        </Link>
      </div>
    </details>
  );
}
