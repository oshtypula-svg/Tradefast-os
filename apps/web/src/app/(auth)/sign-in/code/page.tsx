import type { Metadata } from "next";
import { safeNext } from "../../../../lib/env";
import { CodeForm } from "./CodeForm";

export const metadata: Metadata = { title: "Sign in with a code · TradeFast OS" };

export default async function CodePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; email?: string }>;
}) {
  const params = await searchParams;
  return (
    <>
      <h1>Sign in with a code</h1>
      <p className="tf-auth__lead">We&apos;ll email you a 6-digit code. No password needed.</p>
      <CodeForm next={safeNext(params.next)} initialEmail={params.email ?? ""} />
    </>
  );
}
