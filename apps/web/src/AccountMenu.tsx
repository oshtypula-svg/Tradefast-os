"use client";

import { Avatar } from "@tradefast/ui/web";
import { LogOut } from "lucide-react";
import { useEffect, useRef } from "react";
import { signOutAction } from "./app/(auth)/actions";

/** The signed-in person, with sign-out. Closes on Escape or outside click. */
export function AccountMenu({ name, email }: { name: string; email: string }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent | KeyboardEvent) => {
      const el = ref.current;
      if (!el?.open) return;
      if (
        event instanceof KeyboardEvent ? event.key === "Escape" : !el.contains(event.target as Node)
      ) {
        el.open = false;
        if (event instanceof KeyboardEvent) el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  return (
    <details className="tf-account" ref={ref}>
      <summary className="tf-account__trigger" aria-label={`Account: ${name}`}>
        <Avatar name={name} size="sm" />
      </summary>
      <div className="tf-account__panel">
        <p className="tf-account__name">{name}</p>
        {email && email !== name && <p className="tf-account__email">{email}</p>}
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
