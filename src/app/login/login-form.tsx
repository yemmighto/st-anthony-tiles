"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import styles from "./login.module.css";
import PasswordInput from "@/components/PasswordInput";
import TileShowcase from "./tile-showcase";

type Tile = {
  id: string;
  label: string;
  sublabel: string | null;
  imageUrl: string;
};

function LoginFormInner({
  businessName,
  showcaseTiles,
}: {
  businessName: string;
  showcaseTiles: Tile[];
}) {
  const router = useRouter();
  const params = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/rbac/me", { cache: "no-store" });
        const json = await res.json();
        if (!cancelled && json?.data?.authenticated) {
          const next = params.get("next") || "/dashboard";
          router.replace(next);
          return;
        }
      } catch {
        // ignore
      }
      if (!cancelled) setChecking(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [router, params]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const json = await res.json();

      if (!res.ok) {
        setError(json?.error?.message || "Login failed");
        setLoading(false);
        return;
      }

      const next = params.get("next") || "/dashboard";
      router.push(next);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
      setLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.split}>
        {/* LEFT — form panel */}
        <section className={styles.formPanel}>
          <div className={styles.formInner}>
            <div className={styles.brandLine}>{businessName}</div>
            <h1 className={styles.heading}>Your account</h1>
            <p className={styles.subheading}>
              Sign in to manage orders, inventory, and your team.
            </p>

            {error && <div className={styles.error}>{error}</div>}

            <form className={styles.form} onSubmit={onSubmit}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  className={styles.input}
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="password">
                  Password
                </label>
                <PasswordInput
                  id="password"
                  className={styles.input}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={setPassword}
                  placeholder="Enter your password"
                />
              </div>

              <button
                className={styles.button}
                type="submit"
                disabled={loading || checking}
              >
                {loading ? "Signing in…" : "Sign in"}
              </button>

              <div className={styles.links}>
                <Link href="/forgot-password" className={styles.link}>
                  Forgot password?
                </Link>
              </div>
            </form>

            <div className={styles.footerNote}>
              Powered by ST ANTHONY ERP
            </div>
          </div>
        </section>

        {/* RIGHT — tile showcase */}
        <section className={styles.showcasePanel}>
          <TileShowcase tiles={showcaseTiles} />
        </section>
      </div>
    </main>
  );
}

export default function LoginForm(props: {
  businessName: string;
  showcaseTiles: Tile[];
}) {
  return (
    <Suspense fallback={null}>
      <LoginFormInner {...props} />
    </Suspense>
  );
}
