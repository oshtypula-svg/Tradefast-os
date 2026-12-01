import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { twoStepDestination } from "../../../../lib/env";
import { getTwoStep } from "../../../../lib/workspace";
import { RecoveryCodes } from "../../../security/RecoveryCodes";

export const metadata: Metadata = { title: "Recovery codes" };

/** Shows a new set of recovery codes once, after two-step sign-in. */
export default async function RecoveryCodesPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const twoStep = await getTwoStep();
  const { next } = await searchParams;
  if (!twoStep.enabled) redirect("/security");
  if (twoStep.level !== "aal2") redirect(`/two-step?next=${encodeURIComponent(next ?? "/")}`);
  return (
    <>
      <h1>Save your recovery codes</h1>
      <p className="tf-auth__lead">
        If you lose your phone, each of these codes lets you sign in once. Keep them somewhere safe,
        such as a password manager or a printed copy. Any earlier codes no longer work.
      </p>
      <RecoveryCodes continueTo={twoStepDestination(next)} />
    </>
  );
}
