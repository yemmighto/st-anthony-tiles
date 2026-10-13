"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./categories.module.css";

type Row = { id: string; name: string; productCount: number };

export default function CategoriesClient({
  canManage,
  categories,
}: {
  canManage: boolean;
  categories: Row[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null); setSaving(true);
    const res = await fetch("/api/categories", {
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
        <h1 className={styles.title}>Categories</h1>
        <p className={styles.subtitle}>{categories.length} categor{categories.length === 1 ? "y" : "ies"}</p>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {canManage && (
        <form className={styles.addRow} onSubmit={add}>
          <input className={styles.input} placeholder="New category name…" value={name} onChange={(e) => setName(e.target.value)} />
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
          {categories.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td className={styles.muted}>{c.productCount}</td>
            </tr>
          ))}
          {categories.length === 0 && (
            <tr><td colSpan={2} className={styles.muted}>No categories yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
