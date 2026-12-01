import type { ReactNode } from "react";
import { cx } from "./cx";

export function Spinner({
  size = "md",
  label = "Loading",
}: {
  size?: "sm" | "md";
  label?: string;
}) {
  return (
    <span
      className={cx("tf-spinner", `tf-spinner--${size}`)}
      role={label ? "status" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
    />
  );
}

/** Placeholder block shown while content loads. */
export function Skeleton({
  width,
  height = 16,
  className,
}: {
  width?: number | string;
  height?: number | string;
  className?: string;
}) {
  return <span className={cx("tf-skeleton", className)} style={{ width, height }} aria-hidden />;
}

interface StateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action }: StateProps) {
  return (
    <div className="tf-state">
      {icon && <div className="tf-state__icon">{icon}</div>}
      <p className="tf-state__title">{title}</p>
      {description && <p className="tf-state__description">{description}</p>}
      {action && <div className="tf-state__action">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, description, icon, action }: StateProps) {
  return (
    <div className="tf-state tf-state--error" role="alert">
      {icon && <div className="tf-state__icon">{icon}</div>}
      <p className="tf-state__title">{title}</p>
      {description && <p className="tf-state__description">{description}</p>}
      {action && <div className="tf-state__action">{action}</div>}
    </div>
  );
}

export interface OfflineBannerProps {
  /** Number of changes saved on this device and waiting to sync. */
  pendingChanges?: number;
  action?: ReactNode;
}

/** Tells the user they are offline and that their work is kept locally. */
export function OfflineBanner({ pendingChanges = 0, action }: OfflineBannerProps) {
  const pending =
    pendingChanges === 0
      ? "Changes you make are saved on this device."
      : `${pendingChanges} ${pendingChanges === 1 ? "change is" : "changes are"} saved on this device and will sync when you're back online.`;
  return (
    <div className="tf-offline" role="status">
      <strong>You're offline.</strong> <span>{pending}</span>
      {action && <span className="tf-offline__action">{action}</span>}
    </div>
  );
}
