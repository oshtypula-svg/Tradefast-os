import type { HTMLAttributes, ReactNode } from "react";
import { formatMoney, formatQuantity, initials, type MoneyFormatOptions } from "../format";
import { cx } from "./cx";

export function Card({
  className,
  padded = true,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return <div className={cx("tf-card", padded && "tf-card--padded", className)} {...rest} />;
}

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

/** A status pill. Always pair color with text so it never relies on color alone. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("tf-badge", `tf-badge--${tone}`)}>{children}</span>;
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={cx("tf-avatar", `tf-avatar--${size}`)} role="img" aria-label={name}>
      {initials(name)}
    </span>
  );
}

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Makes the whole row a link. */
  href?: string;
  onClick?: () => void;
}

export function ListRow({ title, subtitle, leading, trailing, href, onClick }: ListRowProps) {
  const body = (
    <>
      {leading && <span className="tf-row__leading">{leading}</span>}
      <span className="tf-row__text">
        <span className="tf-row__title">{title}</span>
        {subtitle && <span className="tf-row__subtitle">{subtitle}</span>}
      </span>
      {trailing && <span className="tf-row__trailing">{trailing}</span>}
    </>
  );
  if (href)
    return (
      <a className="tf-row tf-row--interactive" href={href}>
        {body}
      </a>
    );
  if (onClick)
    return (
      <button type="button" className="tf-row tf-row--interactive" onClick={onClick}>
        {body}
      </button>
    );
  return <div className="tf-row">{body}</div>;
}

/** Money from integer cents, with tabular figures. Negative amounts use the danger color. */
export function Money({
  cents,
  emphasizeNegative = false,
  ...options
}: { cents: number; emphasizeNegative?: boolean } & MoneyFormatOptions) {
  return (
    <span
      className={cx("tf-numeric", emphasizeNegative && cents < 0 && "tf-text-danger")}
      data-value={cents}
    >
      {formatMoney(cents, options)}
    </span>
  );
}

export function Quantity({ value, unit }: { value: number; unit?: string }) {
  return <span className="tf-numeric">{formatQuantity(value, unit)}</span>;
}

export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="tf-visually-hidden">{children}</span>;
}
