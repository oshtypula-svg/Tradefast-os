"use client";

import { Avatar } from "@tradefast/ui/web";
import { LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { signOutAction } from "./app/(auth)/actions";
import { useDetailsDismiss } from "./useDetailsDismiss";

/** The signed-in person, with sign-out. Closes on Escape or outside click. */
export function AccountMenu({ name, email }: { name: string; email: string }) {
  const ref = useDetailsDismiss();

  return (
    <details className="tf-account" ref={ref}>
      <summary className="tf-account__trigger">
        <span aria-hidden>
          <Avatar name={name} size="sm" />
        </span>
        <span className="tf-visually-hidden">Account: {name}</span>
      </summary>
      <div className="tf-account__panel">
        <p className="tf-account__name">{name}</p>
        {email && email !== name && <p className="tf-account__email">{email}</p>}
        <Link href="/security" className="tf-account__item">
          <ShieldCheck size={16} aria-hidden />
          Security and devices
        </Link>
        <form action={signOutAction}>
          <button type="submit" className="tf-account__item">
            <LogOut size={16} aria-hidden />
            Sign out
          </button>
        </form>
        <form action={signOutAction}>
          <input type="hidden" name="scope" value="global" />
          <button type="submit" className="tf-account__item">
            <LogOut size={16} aria-hidden />
            Sign out on all devices
          </button>
        </form>
      </div>
    </details>
  );
}
