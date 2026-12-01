import "@fontsource-variable/inter";
import "@tradefast/ui/theme.css";
import "@tradefast/ui/components.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "TradeFast Platform Admin" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
