"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import "./globals.css";

/** Last-resort error screen (errors thrown by the root layout itself). */
export default function GlobalError({ error, reset }: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en-IN">
      <body className="flex min-h-screen items-center justify-center bg-ivory p-6">
        <div className="max-w-md text-center">
          <h1 className="font-display text-4xl text-espresso">Something went wrong</h1>
          <p className="mt-4 text-muted">We couldn&apos;t load the store right now. Please try again in a moment.</p>
          <button
            type="button"
            onClick={reset}
            className="mt-8 min-h-12 border border-forest bg-forest px-7 text-[11px] font-medium uppercase tracking-[0.24em] text-ivory hover:bg-forest-deep"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
