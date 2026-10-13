"use client";

import { useState } from "react";
import styles from "../transfers.module.css";

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  requestedQty: number;
};

export default function DispatchModal({
  transferId,
  lines,
  sourceName,
  onClose,
  onSaved,
}: {
  transferId: string;
  lines: Line[];
  sourceName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [quantities, setQuantities] = useState<Record<string, string>>(
    Object.fromEntries(lines.map((l) => [l.id, String(l.requestedQty)]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const payload = lines
      .map((l) => ({ lineId: l.id, dispatchedQty: Number(quantities[l.id] || 0) }))
      .filter((d) => d.dispatchedQty > 0);

    if (payload.length === 0) { setError("Enter dispatched quantities"); return; }

    setSaving(true);
    const res = await fetch(`/api/transfers/${transferId}/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        lines: payload,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    onSaved();
  }

  return (
    <div onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, background: "rgba(16,24,40,0.5)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 100, padding: 16 }}>
      <div style={{ background: "white", borderRadius: 16, padding: 24, width: "100%",
        maxWidth: 620, maxHeight: "92vh", overflowY: "auto",
        boxShadow: "0 20px 40px rgba(16,24,40,0.2)" }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>Dispatch from {sourceName}</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Dispatched quantities <strong>leave source stock immediately</strong> and are tracked as in-transit until received.
        </div>

        <form onSubmit={submit}>
          {lines.map((l) => (
            <div key={l.id} className={styles.line}>
              <div className={styles.lineHeader}>
                <div>
                  <strong>{l.productName}</strong>
                  <span className={styles.muted} style={{ marginLeft: 8 }}>
                    {l.sku} · {l.baseUnit} · requested {l.requestedQty}
                  </span>
                </div>
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Dispatched qty</label>
                <input className={styles.input} type="number" step="0.001" min="0"
                  value={quantities[l.id] ?? "0"}
                  onChange={(e) => setQuantities({ ...quantities, [l.id]: e.target.value })} />
              </div>
            </div>
          ))}

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Dispatching…" : "Confirm dispatch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
