import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import type { Tone } from "./Display";

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Buttons on the right. */
  actions?: ReactNode;
  /** Small line above the title, e.g. breadcrumbs or a badge. */
  eyebrow?: ReactNode;
}

export function PageHeader({ title, description, actions, eyebrow }: PageHeaderProps) {
  return (
    <div className="tf-page-header">
      <div className="tf-page-header__text">
        {eyebrow && <div className="tf-page-header__eyebrow">{eyebrow}</div>}
        <h1 className="tf-page-header__title">{title}</h1>
        {description && <p className="tf-page-header__description">{description}</p>}
      </div>
      {actions && <div className="tf-page-header__actions">{actions}</div>}
    </div>
  );
}

export interface StatTileProps {
  label: string;
  value: ReactNode;
  /** Context line, e.g. "+12% vs last month". */
  detail?: ReactNode;
  detailTone?: Tone;
}

/** A single headline number. The value uses tabular figures. */
export function StatTile({ label, value, detail, detailTone = "neutral" }: StatTileProps) {
  return (
    <div className="tf-card tf-card--padded tf-stat">
      <p className="tf-stat__label">{label}</p>
      <p className="tf-stat__value tf-numeric">{value}</p>
      {detail && (
        <p className={cx("tf-stat__detail", `tf-stat__detail--${detailTone}`)}>{detail}</p>
      )}
    </div>
  );
}

/** Card with a heading row. */
export function Panel({
  title,
  actions,
  children,
  className,
  flush = false,
  ...rest
}: { title: string; actions?: ReactNode; flush?: boolean } & HTMLAttributes<HTMLElement>) {
  return (
    <section className={cx("tf-card", "tf-panel", className)} {...rest}>
      <header className="tf-panel__header">
        <h2 className="tf-panel__title">{title}</h2>
        {actions}
      </header>
      <div className={cx(!flush && "tf-panel__body")}>{children}</div>
    </section>
  );
}
