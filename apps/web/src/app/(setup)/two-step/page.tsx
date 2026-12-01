import { COMPANY_ROLE_LABELS, requiresMfa } from "@tradefast/types";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTwoStep, getWorkspace } from "../../../lib/workspace";
import { signOutAction } from "../../(auth)/actions";
import { TwoStepForm } from "../../security/TwoStepForm";

export const metadata: Metadata = { title: "Two-step sign-in" };

/**
 * Asks for an authenticator code after sign-in, or sets an app up when the
 * person's role needs one. ?add=1 adds another app from the security page.
 */
export default async function TwoStepPage({
  searchParams,
}: {
  searchParams: Promise<{ add?: string; next?: string }>;
}) {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/auth/signed-out");
  const twoStep = await getTwoStep();
  const params = await searchParams;
  const adding = params.add === "1";
  const next = params.next ?? "/";

  if (adding) {
    // Adding a second app needs this session to have passed two-step already.
    if (twoStep.enabled && twoStep.level !== "aal2") redirect("/two-step");
    return (
      <>
        <h1>Add an authenticator app</h1>
        <p className="tf-auth__lead">
          Keep a second app or phone as a backup, in case you lose this one.
        </p>
        <TwoStepForm mode="setup" next="security" />
      </>
    );
  }

  if (twoStep.level === "aal2") redirect(next === "reset" ? "/reset-password" : "/");
  const role = workspace.current?.role;

  if (twoStep.enabled) {
    return (
      <>
        <h1>Enter your app code</h1>
        <p className="tf-auth__lead">
          Open your authenticator app and enter the 6-digit code for TradeFast.
        </p>
        <TwoStepForm mode="verify" factorId={twoStep.factors[0]?.id} next={next} />
        <form action={signOutAction}>
          <button type="submit" className="tf-link-button">
            Sign out
          </button>
        </form>
      </>
    );
  }

  if (!role || !requiresMfa(role)) redirect("/");
  return (
    <>
      <h1>Turn on two-step sign-in</h1>
      <p className="tf-auth__lead">
        As {role === "owner" ? "an" : "a"} {COMPANY_ROLE_LABELS[role].toLowerCase()} of{" "}
        {workspace.current?.companyName}, you can see money and company settings, so TradeFast asks
        for a code from an authenticator app each time you sign in on a new device.
      </p>
      <TwoStepForm mode="setup" next={next} />
      <form action={signOutAction}>
        <button type="submit" className="tf-link-button">
          Sign out
        </button>
      </form>
    </>
  );
}
