import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import "../(auth)/auth.css";
import "../../screens.css";
import { getSignedInUser } from "../../lib/supabase/server";

/** Signed-in pages outside the workspace, such as setting up a company. */
export default async function SetupLayout({ children }: { children: ReactNode }) {
  if (!(await getSignedInUser())) redirect("/sign-in");
  return (
    <main className="tf-auth">
      <div className="tf-auth__card tf-auth__card--wide">
        <p className="tf-auth__brand">
          <span className="tf-wordmark" role="img" aria-label="TradeFast">
            <span aria-hidden>tradefast</span>
            <span className="tf-wordmark__dot" aria-hidden>
              .
            </span>
          </span>
        </p>
        {children}
      </div>
    </main>
  );
}
