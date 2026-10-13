import Link from "next/link";

export default function NotFound() {
  return (
    <html lang="en">
      <body>
        <div
          style={{
            display: "flex",
            minHeight: "100vh",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            background: "#F7F8FA",
            fontFamily:
              'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
            color: "#101828",
          }}
        >
          <div
            style={{
              maxWidth: 440,
              textAlign: "center",
              background: "#FFFFFF",
              padding: 40,
              borderRadius: 16,
              border: "1px solid #E4E7EC",
              boxShadow: "0 4px 12px rgba(16, 24, 40, 0.08)",
            }}
          >
            <div
              style={{
                fontSize: 64,
                lineHeight: 1,
                marginBottom: 12,
                color: "#0F3D5C",
                fontWeight: 700,
              }}
            >
              404
            </div>
            <h1
              style={{
                fontSize: 22,
                fontWeight: 600,
                margin: "0 0 8px 0",
                color: "#101828",
              }}
            >
              Page not found
            </h1>
            <p
              style={{
                color: "#667085",
                fontSize: 14,
                margin: "0 0 28px 0",
                lineHeight: 1.5,
              }}
            >
              The page you're looking for doesn't exist, was moved, or you
              don't have access to it.
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <Link
                href="/dashboard"
                style={{
                  display: "inline-block",
                  background: "#0F3D5C",
                  color: "white",
                  padding: "10px 18px",
                  borderRadius: 10,
                  fontSize: 13,
                  textDecoration: "none",
                  fontWeight: 500,
                }}
              >
                Back to dashboard
              </Link>
              <Link
                href="/pos"
                style={{
                  display: "inline-block",
                  background: "white",
                  color: "#101828",
                  padding: "10px 18px",
                  borderRadius: 10,
                  fontSize: 13,
                  textDecoration: "none",
                  border: "1px solid #E4E7EC",
                  fontWeight: 500,
                }}
              >
                Open POS
              </Link>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
