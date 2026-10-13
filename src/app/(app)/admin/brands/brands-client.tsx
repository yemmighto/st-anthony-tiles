"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./brands.module.css";

type Row = { id: string; name: string; productCount: number };

export default function BrandsClient({
  canManage,
  brands,
}: {
  canManage: boolean;
  brands: Row[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null); setSaving(true);
    const res = await fetch("/api/brands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    setName("");
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Brands</h1>
        <p className={styles.subtitle}>{brands.length} brand{brands.length === 1 ? "" : "s"}</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {canManage && (
        <form className={styles.addRow} onSubmit={add}>
          <input className={styles.input} placeholder="New brand name…" value={name} onChange={(e) => setName(e.target.value)} />
          <button className={styles.primaryBtn} type="submit" disabled={saving || !name.trim()}>
            {saving ? "Adding…" : "Add"}
          </button>
        </form>
      )}

      <table className={styles.table}>
        <thead>
          <tr><th>Name</th><th>Products</th></tr>
        </thead>
        <tbody>
          {brands.map((b) => (
            <tr key={b.id}>
              <td>{b.name}</td>
              <td className={styles.muted}>{b.productCount}</td>
            </tr>
          ))}
          {brands.length === 0 && (
            <tr><td colSpan={2} className={styles.muted}>No brands yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
