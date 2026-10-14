"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, -apple-system, sans-serif",
          background: "#F7F8FA",
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 420,
            width: "100%",
            background: "white",
            padding: 32,
            borderRadius: 16,
            border: "1px solid #E4E7EC",
            textAlign: "center",
            boxShadow: "0 4px 12px rgba(16,24,40,0.08)",
          }}
        >
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: "0 0 8px 0" }}>
            Something went wrong
          </h1>
          <p style={{ color: "#667085", fontSize: 14, margin: "0 0 24px 0" }}>
            The error has been reported. You can try again or return to the dashboard.
          </p>
          <button
            onClick={reset}
            style={{
              background: "#0F3D5C",
              color: "white",
              border: "none",
              padding: "10px 20px",
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
