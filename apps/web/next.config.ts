import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "@tradefast/ui",
    "@tradefast/api-client",
    "@tradefast/validation",
    "@tradefast/types",
  ],
};

export default config;
