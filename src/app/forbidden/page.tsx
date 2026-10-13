import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <div style={{
      display: "flex", minHeight: "100vh", alignItems: "center",
      justifyContent: "center", padding: 24, fontFamily: "system-ui"
    }}>
      <div style={{
        maxWidth: 400, textAlign: "center", background: "white",
        padding: 32, borderRadius: 16,
        border: "1px solid #E4E7EC", boxShadow: "0 4px 12px rgba(16,24,40,0.08)"
      }}>
        <div style={{ fontSize: 48, marginBottom: 8 }}>🔒</div>
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: "0 0 8px 0" }}>
          Access denied
        </h1>
        <p style={{ color: "#667085", fontSize: 14, margin: "0 0 24px 0" }}>
          Your account does not have permission to view this page.
          If you think this is a mistake, contact your administrator.
        </p>
        <Link href="/dashboard" style={{
          display: "inline-block", background: "#0F3D5C", color: "white",
          padding: "10px 18px", borderRadius: 10, fontSize: 13,
          textDecoration: "none", fontWeight: 500
        }}>
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
