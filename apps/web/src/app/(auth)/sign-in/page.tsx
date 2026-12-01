import type { Metadata } from "next";
import { safeNext } from "../../../lib/env";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in · TradeFast OS" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <>
      <h1>Sign in</h1>
      <SignInForm next={safeNext(params.next)} linkError={params.error === "link"} />
    </>
  );
}
