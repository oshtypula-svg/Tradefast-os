import type { FormState } from "./actions";

/** Form-level error or notice, announced to screen readers. */
export function FormMessage({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p className="tf-auth__message tf-auth__message--error" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.notice) {
    return (
      <p className="tf-auth__message tf-auth__message--notice" role="status">
        {state.notice}
      </p>
    );
  }
  return null;
}
