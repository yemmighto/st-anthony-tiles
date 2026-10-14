"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import styles from "../login/login.module.css";

function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [resetUrl, setResetUrl] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setResetUrl(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      setLoading(false);

      if (!res.ok) {
        setError(json?.error?.message || "Something went wrong");
        return;
      }

      setSuccess(
        json?.data?.message ||
          "If an account exists for that email, a reset link has been generated."
      );
      if (json?.data?.resetUrl) setResetUrl(json.data.resetUrl);
    } catch {
      setLoading(false);
      setError("Network error. Please try again.");
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.brand}>ST ANTHONY</h1>
        <p className={styles.tagline}>Reset your password</p>

        {error && <div className={styles.error}>{error}</div>}

        {success && (
          <div className={styles.error} style={{ background: "var(--color-success-bg)", color: "var(--color-success-fg)" }}>
            {success}
          </div>
        )}

        {!success && (
          <form className={styles.form} onSubmit={onSubmit}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="email">Email</label>
              <input
                id="email"
                className={styles.input}
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@example.com"
              />
            </div>
            <button className={styles.button} type="submit" disabled={loading}>
              {loading ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}

        {resetUrl && (
          <div
            style={{
              marginTop: 16,
              padding: 12,
              background: "var(--color-info-bg)",
              color: "var(--color-info-fg)",
              borderRadius: 8,
              fontSize: 12,
              wordBreak: "break-all",
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              Dev mode — reset link:
            </div>
            <Link href={resetUrl} style={{ color: "inherit", textDecoration: "underline" }}>
              {resetUrl}
            </Link>
          </div>
        )}

        <div className={styles.hint}>
          <Link href="/login" style={{ color: "inherit" }}>← Back to sign in</Link>
        </div>
      </div>
    </main>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
