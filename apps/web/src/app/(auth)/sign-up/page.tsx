import type { Metadata } from "next";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Create account · TradeFast OS" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; invited?: string }>;
}) {
  const { email = "", invited } = await searchParams;
  return (
    <>
      <h1>Create your account</h1>
      <p className="tf-auth__lead">
        {invited
          ? "Use the email your invite was sent to. You'll join the team once you confirm it."
          : "You'll set up your company next."}
      </p>
      <SignUpForm initialEmail={email.slice(0, 254)} />
    </>
  );
}
