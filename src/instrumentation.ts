import * as Sentry from "@sentry/nextjs";

/**
 * Server-side error monitoring (Next.js instrumentation hook).
 * Sentry stays off until NEXT_PUBLIC_SENTRY_DSN is set.
 * No personal data is sent (dataCollection all off).
 */
export function register() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init({
      dsn,
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: 0.1,
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false, urlQueryParams: false, httpBodies: [] },
    });
  }
}

/** Unhandled errors in server components, route handlers and server actions. */
export const onRequestError = Sentry.captureRequestError;
