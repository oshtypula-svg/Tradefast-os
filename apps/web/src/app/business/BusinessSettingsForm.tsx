"use client";

import {
  CURRENCIES,
  WEEKDAY_NAMES,
  type BusinessSettings,
  type Currency,
  type DateFormat,
} from "@tradefast/types";
import { Button, Checkbox, Select, TextField } from "@tradefast/ui/web";
import { useActionState, useMemo, useRef } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { saveBusinessSettingsAction } from "./actions";

const CURRENCY_LABELS: Record<Currency, string> = {
  USD: "US dollar (USD)",
  CAD: "Canadian dollar (CAD)",
  MXN: "Mexican peso (MXN)",
  EUR: "Euro (EUR)",
  GBP: "Pound sterling (GBP)",
  AUD: "Australian dollar (AUD)",
};

const DATE_FORMAT_LABELS: [DateFormat, string][] = [
  ["mdy", "Month first (12/31/2026)"],
  ["dmy", "Day first (31/12/2026)"],
  ["ymd", "Year first (2026-12-31)"],
];

/** Weekdays 08:00 to 17:00, suggested until the company saves its own. */
const SUGGESTED_HOURS = WEEKDAY_NAMES.map((_, d) =>
  d === 0 || d === 6 ? { closed: true } : { closed: false, open: "08:00", close: "17:00" },
);

function percent(bp: number | null): string {
  if (bp === null) return "";
  return (bp / 100).toFixed(2).replace(/\.?0+$/, "");
}

/** Business hours, tax and formats. A read-only copy shows the fields disabled. */
export function BusinessSettingsForm({
  settings,
  readOnly = false,
}: {
  settings: BusinessSettings;
  readOnly?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveBusinessSettingsAction,
    {},
  );
  // A new key per result re-creates the form from the values just sent.
  const submissions = useRef(0);
  const formKey = useMemo(() => (submissions.current += 1), [state]);
  const typed = state.values;
  const hours = settings.hours ?? SUGGESTED_HOURS;
  const err = (key: string) => state.fields?.[key];

  return (
    <form key={formKey} action={action} noValidate className="tf-company-form">
      <FormMessage state={state} />
      <fieldset disabled={readOnly} className="tf-company-form__fields">
        <fieldset className="tf-choice-group tf-hours" aria-describedby="hours-hint">
          <legend className="tf-field__label">Business hours</legend>
          <p id="hours-hint" className="tf-field__hint">
            In your company&apos;s time zone.
            {settings.hours === null && " These are suggested hours until you save your own."}
          </p>
          {WEEKDAY_NAMES.map((day, d) => {
            const h = hours[d] ?? { closed: true };
            const open = typed ? typed[`day${d}-open`] === "on" : !h.closed;
            return (
              <div key={day} className="tf-hours__day">
                <Checkbox name={`day${d}-open`} label={`Open ${day}`} defaultChecked={open} />
                <TextField
                  label={`${day} opens`}
                  hideLabel
                  name={`day${d}-from`}
                  type="time"
                  defaultValue={typed?.[`day${d}-from`] ?? h.open ?? ""}
                  error={err(`hours.${d}.open`)}
                />
                <TextField
                  label={`${day} closes`}
                  hideLabel
                  name={`day${d}-to`}
                  type="time"
                  defaultValue={typed?.[`day${d}-to`] ?? h.close ?? ""}
                  error={err(`hours.${d}.close`)}
                />
              </div>
            );
          })}
        </fieldset>

        <div className="tf-company-form__row">
          <TextField
            label="Tax name"
            name="taxLabel"
            hint="As it appears on estimates and invoices, such as Sales tax, GST or VAT."
            defaultValue={typed?.["taxLabel"] ?? settings.tax.label}
            error={err("tax.label")}
          />
          <TextField
            label="Default tax rate (%)"
            name="taxRate"
            inputMode="decimal"
            hint="Your own rate. Leave it empty for no default."
            defaultValue={typed?.["taxRate"] ?? percent(settings.tax.defaultRateBp)}
            error={err("tax.defaultRateBp")}
          />
        </div>
        <TextField
          label="Tax registration number"
          name="taxRegistration"
          hint="Optional. Shown on invoices."
          defaultValue={typed?.["taxRegistration"] ?? settings.tax.registration ?? ""}
          error={err("tax.registration")}
        />
        <Checkbox
          name="pricesIncludeTax"
          label="Prices already include tax"
          defaultChecked={
            typed ? typed["pricesIncludeTax"] === "on" : settings.tax.pricesIncludeTax
          }
        />

        <Select
          label="Currency"
          name="currency"
          defaultValue={typed?.["currency"] ?? settings.formats.currency}
          options={CURRENCIES.map((c) => ({ value: c, label: CURRENCY_LABELS[c] }))}
          error={err("formats.currency")}
        />
        <fieldset className="tf-choice-group">
          <legend className="tf-field__label">Date format</legend>
          {DATE_FORMAT_LABELS.map(([value, label]) => (
            <div key={value} className="tf-check">
              <input
                id={`date-${value}`}
                type="radio"
                name="dateFormat"
                value={value}
                className="tf-check__input"
                defaultChecked={(typed?.["dateFormat"] ?? settings.formats.dateFormat) === value}
              />
              <label htmlFor={`date-${value}`}>{label}</label>
            </div>
          ))}
        </fieldset>
        <fieldset className="tf-choice-group">
          <legend className="tf-field__label">Week starts on</legend>
          {(
            [
              ["0", "Sunday"],
              ["1", "Monday"],
            ] as const
          ).map(([value, label]) => (
            <div key={value} className="tf-check">
              <input
                id={`week-${value}`}
                type="radio"
                name="weekStartsOn"
                value={value}
                className="tf-check__input"
                defaultChecked={
                  (typed?.["weekStartsOn"] ?? String(settings.formats.weekStartsOn)) === value
                }
              />
              <label htmlFor={`week-${value}`}>{label}</label>
            </div>
          ))}
        </fieldset>
        {!readOnly && (
          <div>
            <Button type="submit" loading={pending}>
              Save
            </Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
