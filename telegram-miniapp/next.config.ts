import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@rabbitty/api", "@rabbitty/core", "@rabbitty/database-core", "@rabbitty/legal", "@rabbitty/ui"],
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000',
    NEXT_PUBLIC_BUNZ_CONTRACT_ADDRESS: process.env.NEXT_PUBLIC_BUNZ_CONTRACT_ADDRESS || '',
    NEXT_PUBLIC_RPC_URL: process.env.NEXT_PUBLIC_RPC_URL || 'https://rpc.sepolia.org',
    NEXT_PUBLIC_CHAIN_ID: process.env.NEXT_PUBLIC_CHAIN_ID || '11155111',
  },
  async headers() {
    const isDev = process.env.NODE_ENV !== "production";
    const scriptSrc = [
      "'self'",
      ...(isDev ? ["'unsafe-eval'"] : []),
      "'unsafe-inline'",
      "https://telegram.org",
      "https://*.telegram.org",
      "https://js.stripe.com",
    ].join(" ");
    return [
      {
        source: "/.well-known/apple-app-site-association",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src ${scriptSrc}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              // Notas de voz: se reproducen desde blob: (descarga autenticada)
              // y desde data: (audios históricos). Sin esta directiva caen en
              // default-src y el navegador las bloquea ("Load failed").
              "media-src 'self' blob: data:",
              "font-src 'self' data:",
              // MapLibre GL crea su worker desde un blob local (tiles vectoriales).
              "worker-src 'self' blob:",
              "child-src 'self' blob:",
              "connect-src 'self' https: wss:",
              // Landings de tenant (626cafe.rabbitty.me, etc.) se muestran en el
              // navegador in-app: sin esto el iframe queda en blanco por CSP.
              "frame-src 'self' https://telegram.org https://js.stripe.com https://*.stripe.com https://rabbitty.me https://*.rabbitty.me",
              "manifest-src 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
