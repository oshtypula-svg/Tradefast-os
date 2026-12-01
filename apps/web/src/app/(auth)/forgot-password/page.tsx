import type { Metadata } from "next";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Reset password · TradeFast OS" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1>Reset your password</h1>
      <p className="tf-auth__lead">We&apos;ll email you a link to choose a new one.</p>
      <ForgotForm />
    </>
  );
}
