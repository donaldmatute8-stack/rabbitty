import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@rabbitty/legal"],
  // Chromium y Puppeteer se cargan en Node, no en el bundle de Next.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
};

export default nextConfig;
