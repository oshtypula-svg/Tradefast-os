import type { Metadata } from "next";
import Link from "next/link";
import { CodeForm } from "../sign-in/code/CodeForm";

export const metadata: Metadata = { title: "Check your email · TradeFast OS" };

export default async function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email = "" } = await searchParams;
  return (
    <>
      <h1>Check your email</h1>
      <p className="tf-auth__lead">
        We sent a confirmation link{email ? ` to ${email}` : ""}. Open it on this device, or enter
        the 6-digit code from the email below.
      </p>
      <ConfirmWithCode email={email} />
      <p className="tf-auth__lead">
        Wrong email? <Link href="/sign-up">Start again</Link>
      </p>
    </>
  );
}

function ConfirmWithCode({ email }: { email: string }) {
  // Same two-step form, starting on the code step because the code is already sent.
  return <CodeForm next="/" initialEmail={email} startOnCode />;
}
