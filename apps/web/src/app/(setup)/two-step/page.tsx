import { COMPANY_ROLE_LABELS, requiresMfa } from "@tradefast/types";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { twoStepDestination } from "../../../lib/env";
import { getTwoStep, getWorkspace } from "../../../lib/workspace";
import { signOutAction } from "../../(auth)/actions";
import { RecoveryCodeForm } from "../../security/RecoveryCodeForm";
import { TwoStepForm } from "../../security/TwoStepForm";

export const metadata: Metadata = { title: "Two-step sign-in" };

/**
 * Asks for an authenticator code after sign-in, or sets an app up when the
 * person's role needs one. ?add=1 adds another app from the security page;
 * ?recovery=1 takes a recovery code instead of an app code.
 */
export default async function TwoStepPage({
  searchParams,
}: {
  searchParams: Promise<{ add?: string; next?: string; recovery?: string; recovered?: string }>;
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

  if (twoStep.level === "aal2") redirect(twoStepDestination(next));
  const role = workspace.current?.role;
  const signOut = (
    <form action={signOutAction}>
      <button type="submit" className="tf-link-button">
        Sign out
      </button>
    </form>
  );

  if (twoStep.enabled && params.recovery === "1") {
    return (
      <>
        <h1>Use a recovery code</h1>
        <p className="tf-auth__lead">
          Lost the phone with your authenticator app? Enter one of your recovery codes. Your
          authenticator apps are then removed, so you can set up a new one.
        </p>
        <RecoveryCodeForm next={next} />
        <Link className="tf-security__action" href={`/two-step?next=${encodeURIComponent(next)}`}>
          Use an app code instead
        </Link>
        {signOut}
      </>
    );
  }

  if (twoStep.enabled) {
    return (
      <>
        <h1>Enter your app code</h1>
        <p className="tf-auth__lead">
          Open your authenticator app and enter the 6-digit code for TradeFast.
        </p>
        <TwoStepForm mode="verify" next={next} />
        <Link
          className="tf-security__action"
          href={`/two-step?recovery=1&next=${encodeURIComponent(next)}`}
        >
          Lost your phone? Use a recovery code
        </Link>
        {signOut}
      </>
    );
  }

  if (!role || !requiresMfa(role)) redirect(twoStepDestination(next));
  return (
    <>
      <h1>Turn on two-step sign-in</h1>
      {params.recovered === "1" && (
        <p className="tf-auth__message tf-auth__message--notice" role="status">
          Recovery code accepted. Set up an authenticator app on your new phone to continue.
        </p>
      )}
      <p className="tf-auth__lead">
        As {role === "owner" ? "an" : "a"} {COMPANY_ROLE_LABELS[role].toLowerCase()} of{" "}
        {workspace.current?.companyName}, you can see money and company settings, so TradeFast asks
        for a code from an authenticator app each time you sign in on a new device.
      </p>
      <TwoStepForm mode="setup" firstApp next={next} />
      {signOut}
    </>
  );
}
