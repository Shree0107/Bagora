import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content Security Policy. Razorpay Checkout loads its script from
 * checkout.razorpay.com and opens frames on api.razorpay.com; Supabase serves
 * product images and auth. Sentry events go through the same-origin
 * /monitoring tunnel, so they need no extra origin.
 * 'unsafe-inline' scripts are required by Next.js' inline bootstrap and the
 * JSON-LD blocks (a nonce would force every page to render dynamically).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://checkout.razorpay.com",
  "img-src 'self' data: blob: https://*.supabase.co https://*.razorpay.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.razorpay.com",
  "frame-src https://api.razorpay.com https://checkout.razorpay.com",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")',
  },
];

const nextConfig: NextConfig = {
  // Cache Components is intentionally OFF: almost every page reads the
  // Supabase auth cookie, so the classic "dynamic by default" model is simpler.
  cacheComponents: false,
  poweredByHeader: false,

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  images: {
    // AVIF first (smallest), WebP fallback. Next resizes per device and lazy-loads by default.
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    // Product images uploaded by admins live in Supabase Storage.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  async redirects() {
    return [{ source: "/shop/backpacks", destination: "/shop/work-bags", permanent: true }];
  },

  experimental: {
    serverActions: {
      // Admin image uploads go through a Server Action. Vercel caps request
      // bodies at 4.5 MB, so stay just under that.
      bodySizeLimit: "4mb",
    },
  },
};

// Sentry: inactive until NEXT_PUBLIC_SENTRY_DSN is set (see instrumentation*.ts).
// Source maps are uploaded only when SENTRY_AUTH_TOKEN / SENTRY_ORG / SENTRY_PROJECT exist.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Source maps are uploaded to Sentry only, then deleted: never served publicly.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, deleteSourcemapsAfterUpload: true },
  tunnelRoute: "/monitoring",
  silent: true,
  telemetry: false,
});
