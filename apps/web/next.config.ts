import type { NextConfig } from "next";

const https = (process.env["NEXT_PUBLIC_SITE_URL"] ?? "").startsWith("https://");

/**
 * Headers on every page (Phase 02 security pass). No page may be framed by
 * another site (clickjacking on sign-in and money screens), browsers must not
 * guess content types, and links to other sites carry only the origin. A full
 * script Content-Security-Policy with nonces is a pre-launch item (decision 0012).
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)",
  },
  ...(https
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@tradefast/ui",
    "@tradefast/api-client",
    "@tradefast/validation",
    "@tradefast/types",
  ],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default config;
