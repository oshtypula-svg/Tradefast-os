"use client";

import {
  AppShell,
  CommandPalette,
  useCommandPaletteShortcut,
  type Command,
} from "@tradefast/ui/web";
import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Membership } from "@tradefast/types";
import { AccountMenu } from "./AccountMenu";
import { CompanySwitcher } from "./CompanySwitcher";
import { allSections, navGroups } from "./nav";

const COLLAPSED_KEY = "tf.sidebar.collapsed";

function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={compact ? "tf-wordmark tf-wordmark--compact" : "tf-wordmark"}
      role="img"
      aria-label="TradeFast"
    >
      <span aria-hidden>{compact ? "t" : "tradefast"}</span>
      <span className="tf-wordmark__dot" aria-hidden>
        .
      </span>
    </span>
  );
}

export function WorkspaceShell({
  children,
  user,
  memberships,
  current,
}: {
  children: ReactNode;
  user: { name: string; email: string };
  memberships: Membership[];
  current: Membership;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
    } catch {
      // Storage unavailable (private mode): keep the default.
    }
  }, []);

  const onCollapsedChange = (value: boolean) => {
    setCollapsed(value);
    try {
      localStorage.setItem(COLLAPSED_KEY, value ? "1" : "0");
    } catch {
      // Ignore: the preference just won't persist.
    }
  };

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  useCommandPaletteShortcut(openPalette);

  const nav = useMemo(
    () =>
      navGroups.map((g) => ({
        ...(g.label ? { label: g.label } : {}),
        items: g.sections.map((s) => ({ href: s.href, label: s.label, icon: s.icon })),
      })),
    [],
  );

  const commands: Command[] = useMemo(
    () =>
      allSections.map((s) => ({
        id: s.href,
        label: s.label,
        icon: s.icon,
        group: "Go to",
        ...(s.keywords ? { keywords: s.keywords } : {}),
      })),
    [],
  );

  return (
    <>
      <AppShell
        brand={<Wordmark />}
        brandCompact={<Wordmark compact />}
        nav={nav}
        activeHref={pathname}
        collapsed={collapsed}
        onCollapsedChange={onCollapsedChange}
        renderLink={(item, props) => <Link href={item.href} {...props} />}
        topBar={
          <>
            <button type="button" className="tf-search-trigger" onClick={openPalette}>
              <Search size={16} aria-hidden />
              <span>Search or jump to</span>
              <kbd aria-hidden>Ctrl K</kbd>
            </button>
            <CompanySwitcher memberships={memberships} current={current} />
            <span style={{ marginInlineStart: "auto" }}>
              <AccountMenu name={user.name} email={user.email} />
            </span>
          </>
        }
      >
        {children}
      </AppShell>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={commands}
        onSelect={(c) => router.push(c.id)}
      />
    </>
  );
}
