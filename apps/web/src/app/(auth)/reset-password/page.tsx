import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSignedInUser } from "../../../lib/supabase/server";
import { getTwoStep } from "../../../lib/workspace";
import { NewPasswordForm } from "./NewPasswordForm";

export const metadata: Metadata = { title: "New password · TradeFast OS" };

/** Reached from the reset email, which signs the person in first. */
export default async function ResetPasswordPage() {
  const user = await getSignedInUser();
  if (!user) redirect("/forgot-password");
  // With two-step sign-in on, the password changes only after the app code.
  const twoStep = await getTwoStep();
  if (twoStep.enabled && twoStep.level !== "aal2") redirect("/two-step?next=reset");
  return (
    <>
      <h1>Choose a new password</h1>
      <p className="tf-auth__lead">For {user.email}.</p>
      <NewPasswordForm />
    </>
  );
}
