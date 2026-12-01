import type { Metadata } from "next";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Create account · TradeFast OS" };

export default function SignUpPage() {
  return (
    <>
      <h1>Create your account</h1>
      <p className="tf-auth__lead">You&apos;ll set up your company next.</p>
      <SignUpForm />
    </>
  );
}
