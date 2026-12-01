"use client";

import { HVAC_CATEGORIES, HVAC_CATEGORY_LABELS, type CompanyProfile } from "@tradefast/types";
import { Button, Checkbox, Select, TextField } from "@tradefast/ui/web";
import { useActionState, useEffect, useMemo, useRef } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/**
 * New company setup and the company profile share this form. Setup leaves out
 * the legal name; a read-only profile shows the same fields disabled.
 */
export function CompanyForm({
  action,
  mode,
  company,
  requestKey,
  readOnly = false,
}: {
  action: Action;
  mode: "create" | "edit";
  company?: CompanyProfile | undefined;
  requestKey?: string | undefined;
  readOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  // React resets a form after its action runs, and a reset puts selects and
  // checkboxes back to their first-render values. A new key per result
  // re-creates the form from the values just sent, so nothing is lost.
  const submissions = useRef(0);
  const formKey = useMemo(() => (submissions.current += 1), [state]);
  const zones = useMemo(() => {
    const list = Intl.supportedValuesOf("timeZone");
    return list.includes("UTC") ? list : [...list, "UTC"];
  }, []);
  const v = (key: keyof CompanyProfile & string, fallback = "") =>
    state.values?.[key] ?? (company?.[key] as string | null | undefined) ?? fallback;
  const chosen = state.values?.["categories"]?.split(",") ?? company?.categories ?? [];

  // New companies start in this device's time zone.
  useEffect(() => {
    const el = formRef.current?.elements.namedItem("timeZone") as HTMLSelectElement | null;
    if (mode === "create" && el && !el.value) {
      const guess = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (zones.includes(guess)) el.value = guess;
    }
  }, [mode, zones]);

  return (
    <form key={formKey} ref={formRef} action={formAction} noValidate className="tf-company-form">
      <FormMessage state={state} />
      {requestKey && <input type="hidden" name="requestKey" value={requestKey} />}
      <fieldset disabled={readOnly} className="tf-company-form__fields">
        <TextField
          label="Company name"
          name="name"
          autoComplete="organization"
          required
          defaultValue={v("name")}
          error={state.fields?.["name"]}
        />
        {mode === "edit" && (
          <TextField
            label="Legal name"
            name="legalName"
            hint="If different from the company name, for invoices and contracts."
            defaultValue={v("legalName")}
            error={state.fields?.["legalName"]}
          />
        )}
        <fieldset className="tf-choice-group" aria-describedby="categories-hint categories-error">
          <legend className="tf-field__label">
            Kinds of work
            <span className="tf-field__required" aria-hidden>
              {" "}
              *
            </span>
          </legend>
          <p id="categories-hint" className="tf-field__hint">
            Choose every kind your company does. You can change this later.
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
        <Select
          label="Time zone"
          name="timeZone"
          required
          placeholder="Choose a time zone"
          defaultValue={v("timeZone")}
          options={zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }))}
          error={state.fields?.["timeZone"]}
        />
        <TextField
          label="Street address"
          name="addressLine1"
          autoComplete="address-line1"
          defaultValue={v("addressLine1")}
          error={state.fields?.["addressLine1"]}
        />
        <TextField
          label="Suite, unit or building"
          name="addressLine2"
          autoComplete="address-line2"
          defaultValue={v("addressLine2")}
          error={state.fields?.["addressLine2"]}
        />
        <div className="tf-company-form__row">
          <TextField
            label="City"
            name="city"
            autoComplete="address-level2"
            defaultValue={v("city")}
            error={state.fields?.["city"]}
          />
          <TextField
            label="State or province"
            name="region"
            autoComplete="address-level1"
            defaultValue={v("region")}
            error={state.fields?.["region"]}
          />
        </div>
        <div className="tf-company-form__row">
          <TextField
            label="ZIP or postal code"
            name="postalCode"
            autoComplete="postal-code"
            defaultValue={v("postalCode")}
            error={state.fields?.["postalCode"]}
          />
          <TextField
            label="Country code"
            name="countryCode"
            autoComplete="country"
            maxLength={2}
            hint="Two letters, such as US or CA."
            defaultValue={v("countryCode", "US")}
            error={state.fields?.["countryCode"]}
          />
        </div>
      </fieldset>
      {!readOnly && (
        <Button type="submit" size="lg" loading={pending}>
          {mode === "create" ? "Create company" : "Save changes"}
        </Button>
      )}
    </form>
  );
}
