import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getWorkspace } from "../../../../lib/workspace";
import { createCompanyAction } from "../../../company/actions";
import { CompanyForm } from "../../../company/CompanyForm";

export const metadata: Metadata = { title: "Set up your company" };

export default async function SetupCompanyPage() {
  const workspace = await getWorkspace();
  if (!workspace) redirect("/auth/signed-out");
  const first = workspace.memberships.length === 0;
  return (
    <>
      <h1>{first ? "Set up your company" : "Add a company"}</h1>
      <p className="tf-auth__lead">
        {first
          ? "Tell us about your business. You'll be its owner, and you can invite your team later."
          : "You'll be the owner of the new company. Your other companies stay as they are."}
      </p>
      {/* A fresh key per visit: retries of this form never make a second company. */}
      <CompanyForm action={createCompanyAction} mode="create" requestKey={crypto.randomUUID()} />
      {!first && (
        <p className="tf-auth__lead">
          <Link href="/">Back to {workspace.current?.companyName ?? "your workspace"}</Link>
        </p>
      )}
    </>
  );
}
