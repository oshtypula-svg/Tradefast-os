"use client";

import { HVAC_CATEGORIES, HVAC_CATEGORY_LABELS, type CompanyServices } from "@tradefast/types";
import { Button, Checkbox, TextField } from "@tradefast/ui/web";
import { useActionState, useMemo, useRef } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { saveServicesAction } from "./actions";

/** Kinds of work and the area served. */
export function ServicesForm({ services }: { services: CompanyServices }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveServicesAction, {});
  // A form action resets the form; a new key per result keeps what was typed.
  const submissions = useRef(0);
  const formKey = useMemo(() => (submissions.current += 1), [state]);
  const v = state.values;
  const chosen = v?.["categories"]?.split(",") ?? services.categories;
  return (
    <form key={formKey} action={action} noValidate className="tf-company-form">
      <FormMessage state={state} />
      <fieldset className="tf-choice-group" aria-describedby="categories-hint categories-error">
        <legend className="tf-field__label">Kinds of work</legend>
        <p id="categories-hint" className="tf-field__hint">
          All four are fully supported. Choose every kind your company does.
        </p>
        {HVAC_CATEGORIES.map((c) => (
          <Checkbox
            key={c}
            name="categories"
            value={c}
            label={HVAC_CATEGORY_LABELS[c]}
            defaultChecked={chosen.includes(c)}
          />
        ))}
        {state.fields?.["categories"] && (
          <p id="categories-error" className="tf-field__error">
            {state.fields["categories"]}
          </p>
        )}
      </fieldset>
      <TextField
        label="Service radius (miles)"
        name="radius"
        inputMode="numeric"
        hint="How far from your company address you take work. Blank if you'd rather list areas."
        defaultValue={v?.["radius"] ?? services.serviceRadiusMiles?.toString() ?? ""}
        error={state.fields?.["radius"]}
      />
      <div className="tf-field">
        <label htmlFor="postal-codes" className="tf-field__label">
          ZIP or postal codes you serve
        </label>
        <p id="postal-codes-hint" className="tf-field__hint">
          One per line or separated by commas. Optional.
        </p>
        <textarea
          id="postal-codes"
          name="postalCodes"
          rows={4}
          className="tf-input tf-textarea"
          aria-describedby={
            state.fields?.["postalCodes"] ? "postal-codes-error" : "postal-codes-hint"
          }
          aria-invalid={state.fields?.["postalCodes"] ? true : undefined}
          defaultValue={v?.["postalCodes"] ?? services.servicePostalCodes.join("\n")}
        />
        {state.fields?.["postalCodes"] && (
          <p id="postal-codes-error" className="tf-field__error">
            {state.fields["postalCodes"]}
          </p>
        )}
      </div>
      <Button type="submit" loading={pending}>
        Save and continue
      </Button>
    </form>
  );
}
