import type { Metadata } from "next";
import { extraSignInMethods, safeNext } from "../../../lib/env";
import { OtherSignIn } from "../OtherSignIn";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in · TradeFast OS" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  return (
    <>
      <h1>Sign in</h1>
      <SignInForm next={next} reason={params.error} />
      <OtherSignIn methods={extraSignInMethods()} next={next} />
    </>
  );
}
