import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@rabbitty/legal"],
  // Chromium y Puppeteer se cargan en Node, no en el bundle de Next.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // Vercel/Next file tracing debe copiar el binario comprimido de Chromium.
  outputFileTracingIncludes: {
    "/api/impresos/pdf": [
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "../../node_modules/@sparticuz/chromium/bin/**/*",
      "../../node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/**/*",
    ],
  },
};

export default nextConfig;
