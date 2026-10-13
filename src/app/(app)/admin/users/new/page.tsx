"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./new-user.module.css";

type Role = { id: string; name: string; description: string | null };
type Branch = { id: string; name: string; code: string; type: string };

export default function NewUserPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<Role[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [locationIds, setLocationIds] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/roles").then((r) => r.json()).then((j) => setRoles(j.data || []));
    fetch("/api/branches").then((r) => r.json()).then((j) => setBranches(j.data || []));
  }, []);

  function toggle<T>(list: T[], value: T, setter: (v: T[]) => void) {
    if (list.includes(value)) setter(list.filter((x) => x !== value));
    else setter([...list, value]);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, roleIds, locationIds }),
    });

    const json = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(json?.error?.message || "Failed to create user");
      return;
    }

    router.push("/admin/users");
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>New user</h1>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={onSubmit}>
        <div className={styles.card}>
          <div className={styles.sectionTitle}>Account details</div>

          <div className={styles.field}>
            <label className={styles.label}>Full name</label>
            <input className={styles.input} required value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input className={styles.input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Initial password</label>
            <input className={styles.input} type="text" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.sectionTitle}>Roles</div>
          <div className={styles.checkboxGroup}>
            {roles.map((r) => (
              <label key={r.id} className={styles.checkboxRow}>
                <input type="checkbox" checked={roleIds.includes(r.id)} onChange={() => toggle(roleIds, r.id, setRoleIds)} />
                <div>
                  <div className={styles.checkboxLabel}>{r.name}</div>
                  {r.description && <div className={styles.checkboxDesc}>{r.description}</div>}
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.sectionTitle}>Branch access</div>
          <div className={styles.checkboxGroup}>
            {branches.map((b) => (
              <label key={b.id} className={styles.checkboxRow}>
                <input type="checkbox" checked={locationIds.includes(b.id)} onChange={() => toggle(locationIds, b.id, setLocationIds)} />
                <div>
                  <div className={styles.checkboxLabel}>{b.name}</div>
                  <div className={styles.checkboxDesc}>{b.code} · {b.type}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.secondaryBtn} onClick={() => router.back()}>Cancel</button>
          <button type="submit" className={styles.primaryBtn} disabled={loading}>
            {loading ? "Creating…" : "Create user"}
          </button>
        </div>
      </form>
    </div>
  );
}
