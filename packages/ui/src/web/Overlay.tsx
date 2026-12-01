"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "./cx";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** "sheet" slides in from the side (web) for longer forms. */
  variant?: "dialog" | "sheet";
}

/**
 * Modal built on the native <dialog> element: focus trapping, Escape to close
 * and the inert background come from the browser.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = "dialog",
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      if (typeof el.showModal === "function") el.showModal();
      else el.setAttribute("open", "");
    } else if (!open && el.open) {
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={cx("tf-dialog", variant === "sheet" && "tf-dialog--sheet")}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="tf-dialog__header">
        <h2 id={titleId} className="tf-dialog__title">
          {title}
        </h2>
        <button type="button" className="tf-dialog__close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      {description && (
        <p id={descId} className="tf-dialog__description">
          {description}
        </p>
      )}
      {children && <div className="tf-dialog__body">{children}</div>}
      {footer && <footer className="tf-dialog__footer">{footer}</footer>}
    </dialog>
  );
}

export interface ToastMessage {
  id: string;
  tone?: "info" | "success" | "warning" | "danger";
  message: ReactNode;
}

/**
 * Renders toasts in a polite live region so screen readers announce them.
 * State lives with the caller; a toast provider comes with the app shells.
 */
export function ToastRegion({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="tf-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx("tf-toast", `tf-toast--${t.tone ?? "info"}`)}>
          <span>{t.message}</span>
          <button
            type="button"
            className="tf-toast__dismiss"
            aria-label="Dismiss"
            onClick={() => onDismiss(t.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
