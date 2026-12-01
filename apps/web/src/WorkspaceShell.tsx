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
import { QUICK_CREATE_RULES, quickCreateItems, visibleSections } from "@tradefast/permissions";
import {
  INTERFACE_MODE_LABELS,
  type Membership,
  type WorkspacePreferences,
} from "@tradefast/types";
import { AccountMenu } from "./AccountMenu";
import { CompanySwitcher } from "./CompanySwitcher";
import { navGroups } from "./nav";
import { usePermissions } from "./PermissionsProvider";
import { QUICK_CREATE_HREFS, QuickCreate } from "./QuickCreate";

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
  preferences,
}: {
  children: ReactNode;
  user: { name: string; email: string };
  memberships: Membership[];
  current: Membership;
  preferences: WorkspacePreferences;
}) {
  const { access } = usePermissions();
  const { workspace, mode } = preferences;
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

  // Only areas the person's permissions open, and in Simple mode only the
  // essentials for their workspace. The server still checks every page.
  const permissions = access?.permissions;
  const groups = useMemo(() => {
    const shown = new Set(visibleSections(permissions, workspace, mode));
    return navGroups
      .map((g) => ({
        ...g,
        sections: g.sections
          .filter((s) => shown.has(s.key))
          // Field workers start from their own work, not a business dashboard.
          .map((s) =>
            s.key === "dashboard" && workspace === "field" ? { ...s, label: "My work" } : s,
          ),
      }))
      .filter((g) => g.sections.length > 0);
  }, [permissions, workspace, mode]);

  const nav = useMemo(() => {
    const toItems = (sections: (typeof groups)[number]["sections"]) =>
      sections.map((s) => ({ href: s.href, label: s.label, icon: s.icon }));
    // Simple mode is one short list; group headings only add noise.
    if (mode === "simple") return [{ items: toItems(groups.flatMap((g) => g.sections)) }];
    return groups.map((g) => ({
      ...(g.label ? { label: g.label } : {}),
      items: toItems(g.sections),
    }));
  }, [groups, mode]);

  const creates = useMemo(
    () => quickCreateItems(permissions, workspace, mode),
    [permissions, workspace, mode],
  );

  const commands: Command[] = useMemo(() => {
    const goTo: Command[] = groups
      .flatMap((g) => g.sections)
      .map((s) => ({
        id: s.href,
        label: s.label,
        icon: s.icon,
        group: "Go to",
        ...(s.keywords ? { keywords: s.keywords } : {}),
      }));
    const create: Command[] = creates.map((key) => ({
      id: `${QUICK_CREATE_HREFS[key]}?create=${key}`,
      label: QUICK_CREATE_RULES[key].label,
      group: "Create",
      keywords: ["new", "add", key],
    }));
    const modes: Command[] =
      mode === "advanced"
        ? [
            {
              id: "/settings#interface-mode",
              label: `Interface mode: ${INTERFACE_MODE_LABELS[mode]}`,
              group: "Settings",
              keywords: ["simple", "professional", "advanced", "density"],
            },
          ]
        : [];
    return [...goTo, ...create, ...modes];
  }, [groups, creates, mode]);

  return (
    <div className="tf-mode" data-interface-mode={mode} data-workspace={workspace}>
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
            <QuickCreate items={creates} />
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
    </div>
  );
}
