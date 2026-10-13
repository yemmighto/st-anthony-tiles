"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../stock-counts.module.css";

type Location = { id: string; name: string; code: string };

export default function NewStockCountClient({ locations }: { locations: Location[] }) {
  const router = useRouter();
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!locationId) {
      setError("Choose a branch");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/stock-counts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationId,
        notes: notes.trim() || undefined,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to start count");
      return;
    }
    router.push(`/stock-counts/${json.data.id}`);
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 640 }}>
      <div className={styles.header}>
        <div>
          <Link
            href="/stock-counts"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>New stock count</h1>
          <p className={styles.subtitle}>
            Snapshot current stock for a branch, walk through the shelves, adjust the
            counted quantities, then submit for approval.
          </p>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit} className={styles.card}>
        <div className={styles.field}>
          <label className={styles.label}>Branch *</label>
          <select
            className={styles.select}
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            <option value="">— Select —</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.code})
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Notes (optional)</label>
          <textarea
            className={styles.textarea}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. End-of-month physical count"
          />
        </div>

        <div className={styles.notice}>
          A snapshot of all <strong>active</strong> products at this branch will be created.
          Discontinued products are excluded.
        </div>

        <div className={styles.actions}>
          <Link href="/stock-counts" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Starting…" : "Start stock count"}
          </button>
        </div>
      </form>
    </div>
  );
}
