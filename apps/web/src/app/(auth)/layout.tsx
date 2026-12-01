import type { ReactNode } from "react";
import "./auth.css";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="tf-auth">
      <div className="tf-auth__card">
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
