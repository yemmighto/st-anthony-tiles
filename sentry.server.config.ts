import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: process.env.NODE_ENV === "production",
  tracesSampleRate: 0.1,
  environment: process.env.NODE_ENV,

  /**
   * Server-side filter — deliberately minimal.
   * Only drop Next.js control-flow messages (notFound/redirect) and aborts.
   * Real server errors (DB failures, API errors) MUST stay visible.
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

    if (name === "AbortError") return null;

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
