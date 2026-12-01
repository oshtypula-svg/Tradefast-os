"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cx } from "./cx";

export interface NavItem {
  href: string;
  label: string;
  icon?: ReactNode;
  /** Small text after the label, e.g. a count or "Soon". */
  meta?: ReactNode;
}

export interface NavSection {
  label?: string;
  items: NavItem[];
}

export interface AppShellProps {
  brand: ReactNode;
  /** Compact brand shown when the sidebar is collapsed. */
  brandCompact: ReactNode;
  nav: NavSection[];
  /** href of the current page. */
  activeHref: string;
  /** Renders each link, so the app can use its router's Link. */
  renderLink?: (
    item: NavItem,
    props: { className: string; "aria-current"?: "page"; children: ReactNode },
  ) => ReactNode;
  topBar?: ReactNode;
  children: ReactNode;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}

const defaultLink: NonNullable<AppShellProps["renderLink"]> = (item, props) => (
  <a href={item.href} {...props} />
);

/**
 * Desktop and tablet shell: collapsible sidebar, top bar, main area.
 * Below 900px the sidebar becomes a drawer opened from the top bar.
 */
export function AppShell({
  brand,
  brandCompact,
  nav,
  activeHref,
  renderLink = defaultLink,
  topBar,
  children,
  collapsed,
  onCollapsedChange,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => setDrawerOpen(false), [activeHref]);

  return (
    <div
      className={cx(
        "tf-shell",
        collapsed && "tf-shell--collapsed",
        drawerOpen && "tf-shell--drawer-open",
      )}
    >
      <a className="tf-skip-link" href="#tf-main">
        Skip to content
      </a>
      <nav className="tf-sidebar" aria-label="Main">
        <div className="tf-sidebar__brand">{collapsed ? brandCompact : brand}</div>
        <div className="tf-sidebar__scroll">
          {nav.map((section, i) => (
            <div key={section.label ?? i} className="tf-sidebar__section">
              {section.label && !collapsed && (
                <p className="tf-sidebar__heading">{section.label}</p>
              )}
              <ul>
                {section.items.map((item) => {
                  const active =
                    item.href === "/"
                      ? activeHref === "/"
                      : activeHref === item.href || activeHref.startsWith(`${item.href}/`);
                  return (
                    <li key={item.href}>
                      {renderLink(item, {
                        className: cx("tf-sidebar__link", active && "tf-sidebar__link--active"),
                        ...(active ? { "aria-current": "page" as const } : {}),
                        children: (
                          <>
                            <span className="tf-sidebar__icon" aria-hidden>
                              {item.icon}
                            </span>
                            <span
                              className={cx("tf-sidebar__label", collapsed && "tf-visually-hidden")}
                            >
                              {item.label}
                            </span>
                            {item.meta && !collapsed && (
                              <span className="tf-sidebar__meta">{item.meta}</span>
                            )}
                          </>
                        ),
                      })}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="tf-sidebar__collapse"
          aria-pressed={collapsed}
          onClick={() => onCollapsedChange(!collapsed)}
        >
          <span aria-hidden>{collapsed ? "»" : "«"}</span>
          <span className={cx(collapsed && "tf-visually-hidden")}>Collapse sidebar</span>
        </button>
      </nav>
      <div className="tf-shell__backdrop" onClick={() => setDrawerOpen(false)} aria-hidden />
      <div className="tf-shell__body">
        <header className="tf-topbar">
          <button
            type="button"
            className="tf-topbar__menu tf-btn tf-btn--ghost tf-btn--icon"
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
          >
            <span aria-hidden>☰</span>
          </button>
          {topBar}
        </header>
        <main id="tf-main" className="tf-shell__main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
