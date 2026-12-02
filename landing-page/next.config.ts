import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@rabbitty/legal"],
  // Chromium y Puppeteer se cargan en Node, no en el bundle de Next.
  // El binario de Chromium no se empaqueta: chromium-min lo descarga en /tmp.
  serverExternalPackages: ["@sparticuz/chromium-min", "puppeteer-core"],
};

export default nextConfig;
