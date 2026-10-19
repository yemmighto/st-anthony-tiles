"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../../new/new-user.module.css";

type Role = { id: string; name: string; description: string | null };
type Branch = { id: string; name: string; code: string; type: string };

export default function EditUserClient({
  user,
  roles,
  branches,
  isSelf,
}: {
  user: {
    id: string;
    name: string;
    email: string;
    status: string;
    roleIds: string[];
    locationIds: string[];
  };
  roles: Role[];
  branches: Branch[];
  isSelf: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(user.name);
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState(user.status);
  const [roleIds, setRoleIds] = useState<string[]>(user.roleIds);
  const [locationIds, setLocationIds] = useState<string[]>(user.locationIds);

  function toggle<T>(list: T[], value: T, setter: (v: T[]) => void) {
    if (list.includes(value)) setter(list.filter((x) => x !== value));
    else setter([...list, value]);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    // 1. Update metadata (name, status, roles, locations)
    const res = await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, status, roleIds, locationIds }),
    });

    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setLoading(false);
      setError(json?.error?.message || "Failed to update user");
      return;
    }

    // 2. If password provided, reset separately
    if (password.trim()) {
      const pwRes = await fetch(`/api/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!pwRes.ok) {
        const json = await pwRes.json().catch(() => ({}));
        setLoading(false);
        setError(
          json?.error?.message ||
            "User details updated, but password reset failed. Try resetting again."
        );
        return;
      }
    }

    setLoading(false);
    router.push("/admin/users");
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div style={{ marginBottom: 16 }}>
        <Link
          href="/admin/users"
          style={{ fontSize: 12, color: "var(--color-text-muted)" }}
        >
          ← Back to users
        </Link>
      </div>
      <h1 className={styles.title}>Edit {user.name}</h1>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={onSubmit}>
        <div className={styles.card}>
          <div className={styles.sectionTitle}>Account details</div>

          <div className={styles.field}>
            <label className={styles.label}>Full name</label>
            <input
              className={styles.input}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input
              className={styles.input}
              type="email"
              value={user.email}
              disabled
              style={{ opacity: 0.6, cursor: "not-allowed" }}
            />
            <div className={styles.checkboxDesc}>
              Email cannot be changed. Disable this account and create a new user if needed.
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Status</label>
            <select
              className={styles.input}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              disabled={isSelf}
            >
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
            {isSelf && (
              <div className={styles.checkboxDesc}>
                You cannot disable your own account.
              </div>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label}>New password (optional)</label>
            <input
              className={styles.input}
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank to keep the current password"
              minLength={6}
            />
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.sectionTitle}>Roles</div>
          <div className={styles.checkboxGroup}>
            {roles.map((r) => (
              <label key={r.id} className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={roleIds.includes(r.id)}
                  onChange={() => toggle(roleIds, r.id, setRoleIds)}
                />
                <div>
                  <div className={styles.checkboxLabel}>{r.name}</div>
                  {r.description && (
                    <div className={styles.checkboxDesc}>{r.description}</div>
                  )}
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
                <input
                  type="checkbox"
                  checked={locationIds.includes(b.id)}
                  onChange={() => toggle(locationIds, b.id, setLocationIds)}
                />
                <div>
                  <div className={styles.checkboxLabel}>{b.name}</div>
                  <div className={styles.checkboxDesc}>
                    {b.code} · {b.type}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className={styles.actions}>
          <Link href="/admin/users" className={styles.secondaryBtn}>
            Cancel
          </Link>
          <button type="submit" className={styles.primaryBtn} disabled={loading}>
            {loading ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
