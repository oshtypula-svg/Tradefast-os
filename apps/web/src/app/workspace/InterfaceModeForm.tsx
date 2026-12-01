"use client";

import {
  INTERFACE_MODES,
  INTERFACE_MODE_LABELS,
  type InterfaceMode,
  type WorkspacePreferences,
} from "@tradefast/types";
import { Button } from "@tradefast/ui/web";
import { useActionState } from "react";
import type { FormState } from "../(auth)/actions";
import { FormMessage } from "../(auth)/FormMessage";
import { saveInterfaceModeAction } from "./actions";

export const MODE_DETAILS: Record<InterfaceMode, string> = {
  simple: "Only what you need for your work, with larger buttons and a short menu.",
  professional: "Everything your role can use, with the full menu.",
  advanced: "Everything in Professional, packed tighter, with more in the command palette.",
};

/** Lets a person pick their own interface mode. Nothing here changes what they may do. */
export function InterfaceModeForm({
  preferences,
  from,
  submitLabel = "Save",
}: {
  preferences: WorkspacePreferences;
  from?: "onboarding";
  submitLabel?: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveInterfaceModeAction, {});
  const picked = preferences.chosen ? preferences.mode : "default";
  return (
    // Keyed on the saved choice so a reset after saving shows it.
    <form key={`${picked}`} action={action} noValidate className="tf-company-form">
      <FormMessage state={state} />
      {from && <input type="hidden" name="from" value={from} />}
      <fieldset className="tf-mode-choice" id="interface-mode">
        <legend className="tf-field__label">Interface mode</legend>
        {(
          [
            [
              "default",
              `Use my role's default (${INTERFACE_MODE_LABELS[preferences.defaultMode]})`,
              "Changes if your role changes.",
            ],
            ...INTERFACE_MODES.map((mode) => [
              mode,
              INTERFACE_MODE_LABELS[mode],
              MODE_DETAILS[mode],
            ]),
          ] as const
        ).map(([value, title, detail]) => (
          <div key={value} className="tf-mode-choice__option">
            <input
              id={`mode-${value}`}
              type="radio"
              name="mode"
              value={value}
              defaultChecked={picked === value}
              aria-describedby={`mode-${value}-detail`}
            />
            <label htmlFor={`mode-${value}`} className="tf-mode-choice__title">
              {title}
            </label>
            <p id={`mode-${value}-detail`} className="tf-mode-choice__detail">
              {detail}
            </p>
          </div>
        ))}
        {state.fields?.["mode"] && (
          <p className="tf-field__error" role="alert">
            {state.fields["mode"]}
          </p>
        )}
      </fieldset>
      <p className="tf-field__hint">
        Your mode only changes how much you see. What you can do is set by your role.
      </p>
      <Button type="submit" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
