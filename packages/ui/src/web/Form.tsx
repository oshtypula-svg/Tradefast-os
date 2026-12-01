"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cx } from "./cx";

interface FieldChrome {
  label: string;
  hint?: ReactNode | undefined;
  error?: ReactNode | undefined;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean | undefined;
}

function Field({
  id,
  label,
  hint,
  error,
  hideLabel,
  required,
  children,
}: FieldChrome & { id: string; required?: boolean | undefined; children: ReactNode }) {
  return (
    <div className={cx("tf-field", error ? "tf-field--error" : false)}>
      <label htmlFor={id} className={cx("tf-field__label", hideLabel && "tf-visually-hidden")}>
        {label}
        {required && (
          <span className="tf-field__required" aria-hidden>
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="tf-field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="tf-field__error">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, hint: unknown, error: unknown) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

export type TextFieldProps = FieldChrome & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function TextField({
  label,
  hint,
  error,
  hideLabel,
  className,
  required,
  ...rest
}: TextFieldProps) {
  const id = useId();
  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      required={required}
    >
      <input
        id={id}
        className={cx("tf-input", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        required={required}
        {...rest}
      />
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export type SelectProps = FieldChrome &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "children"> & {
    options: SelectOption[];
    placeholder?: string;
  };

/** Native select, styled. Native keeps keyboard and screen reader support for free. */
export function Select({
  label,
  hint,
  error,
  hideLabel,
  options,
  placeholder,
  className,
  required,
  ...rest
}: SelectProps) {
  const id = useId();
  return (
    <Field
      id={id}
      label={label}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      required={required}
    >
      <select
        id={id}
        className={cx("tf-input", "tf-select", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        required={required}
        {...rest}
      >
        {placeholder !== undefined && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> & {
  label: ReactNode;
};

export function Checkbox({ label, className, ...rest }: CheckboxProps) {
  const id = useId();
  return (
    <div className={cx("tf-check", className)}>
      <input id={id} type="checkbox" className="tf-check__input" {...rest} />
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

export interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  description?: string;
}

export function Switch({ label, checked, onChange, disabled, description }: SwitchProps) {
  const id = useId();
  return (
    <div className="tf-switch">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-desc` : undefined}
        className="tf-switch__track"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="tf-switch__thumb" />
      </button>
      <label htmlFor={id} className="tf-switch__label">
        {label}
        {description && (
          <span id={`${id}-desc`} className="tf-switch__description">
            {description}
          </span>
        )}
      </label>
    </div>
  );
}
