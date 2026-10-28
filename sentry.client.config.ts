import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: process.env.NODE_ENV === "production",
  tracesSampleRate: 0.1,
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  environment: process.env.NODE_ENV,

  /**
   * Drop transient/expected client-side errors that don't represent bugs.
   * Real application errors (JS bugs, unhandled promise rejections from real
   * logic) still get captured.
   *
   * Filtered categories:
   *   1. Network errors — user connectivity (Chrome/Safari/Firefox variants)
   *   2. AbortError — our api-client timeouts, tab navigation cancels
   *   3. ChunkLoadError — stale tab after new deploy, resolves on reload
   *   4. Next.js control-flow messages — not user-facing bugs
   */
  beforeSend(event, hint) {
    const errFromHint = hint?.originalException;
    const errFromEvent = event.exception?.values?.[0];

    const name =
      (errFromHint as { name?: string } | undefined)?.name ??
      errFromEvent?.type ??
      "";
    const msg =
      (errFromHint as { message?: string } | undefined)?.message ??
      errFromEvent?.value ??
      "";

    // 1. Network errors from user connectivity
    const networkPatterns = [
      /Failed to fetch/i,
      /Load failed/i, // Safari iOS
      /NetworkError/i, // Firefox
      /Network request failed/i,
      /net::ERR_/i, // Chrome net errors
      /The Internet connection appears to be offline/i, // Safari
      /Could not connect to the server/i,
    ];
    if (
      (name === "TypeError" || name === "Error") &&
      networkPatterns.some((p) => p.test(msg))
    ) {
      return null;
    }

    // 2. AbortError from timeouts / navigation
    if (name === "AbortError") return null;

    // 3. Next.js chunk loading after deploy — old tabs, resolved by reload
    if (
      name === "ChunkLoadError" ||
      /Loading chunk \d+ failed/i.test(msg) ||
      /Loading CSS chunk/i.test(msg)
    ) {
      return null;
    }

    // 4. Next.js internal control flow (redirects/notFound)
    if (
      /^NEXT_REDIRECT/.test(msg) ||
      /^NEXT_NOT_FOUND/.test(msg) ||
      /^NEXT_HTTP_ERROR_FALLBACK/.test(msg)
    ) {
      return null;
    }

    return event;
  },
});
