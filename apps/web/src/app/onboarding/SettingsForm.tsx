"use client";

import type { CompanySettings } from "@tradefast/types";
import { Button, TextField } from "@tradefast/ui/web";
import { useActionState, useMemo, useRef } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { saveSettingsAction } from "./actions";

/** How customers reach the company and which units it measures in. */
export function SettingsForm({ settings }: { settings: CompanySettings }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettingsAction, {});
  const submissions = useRef(0);
  const formKey = useMemo(() => (submissions.current += 1), [state]);
  const v = (key: keyof CompanySettings) => state.values?.[key] ?? settings[key] ?? "";
  return (
    <form key={formKey} action={action} noValidate className="tf-company-form">
      <FormMessage state={state} />
      <TextField
        label="Business phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={v("phone")}
        error={state.fields?.["phone"]}
      />
      <TextField
        label="Email for customers"
        name="contactEmail"
        type="email"
        autoComplete="email"
        hint="Shown on estimates and invoices, and where customer replies go."
        defaultValue={v("contactEmail")}
        error={state.fields?.["contactEmail"]}
      />
      <TextField
        label="Website"
        name="website"
        inputMode="url"
        defaultValue={v("website")}
        error={state.fields?.["website"]}
      />
      <fieldset className="tf-choice-group">
        <legend className="tf-field__label">Units</legend>
        <p className="tf-field__hint">Used by load, duct and pipe calculations and on documents.</p>
        {(
          [
            ["imperial", "US (°F, BTU/h, CFM, inches, feet)"],
            ["metric", "Metric (°C, kW, L/s, mm, metres)"],
          ] as const
        ).map(([value, label]) => (
          <div key={value} className="tf-check">
            <input
              id={`units-${value}`}
              type="radio"
              name="units"
              value={value}
              className="tf-check__input"
              defaultChecked={v("units") === value}
            />
            <label htmlFor={`units-${value}`}>{label}</label>
          </div>
        ))}
      </fieldset>
      <Button type="submit" loading={pending}>
        Save and continue
      </Button>
    </form>
  );
}
