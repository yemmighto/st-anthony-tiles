"use client";

import { useState } from "react";
import styles from "../transfers.module.css";

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  dispatchedQty: number;
  receivedQty: number;
};

export default function ReceiveModal({
  transferId,
  lines,
  destinationName,
  onClose,
  onSaved,
}: {
  transferId: string;
  lines: Line[];
  destinationName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const eligible = lines.filter((l) => l.dispatchedQty - l.receivedQty > 0);

  const [accepted, setAccepted] = useState<Record<string, string>>(
    Object.fromEntries(eligible.map((l) => [l.id, String(l.dispatchedQty - l.receivedQty)]))
  );
  const [damaged, setDamaged] = useState<Record<string, string>>(
    Object.fromEntries(eligible.map((l) => [l.id, "0"]))
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const payload = eligible
      .map((l) => ({
        transferLineId: l.id,
        acceptedQty: Number(accepted[l.id] || 0),
        damagedQty: Number(damaged[l.id] || 0),
      }))
      .filter((l) => l.acceptedQty > 0 || l.damagedQty > 0);

    if (payload.length === 0) { setError("Enter received quantities"); return; }

    setSaving(true);
    const res = await fetch(`/api/transfers/${transferId}/receive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        notes: notes || undefined,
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
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>Receive at {destinationName}</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Only <strong>accepted</strong> quantities increase destination stock. Short/partial receipts leave the remaining quantity as an outstanding discrepancy.
        </div>

        <form onSubmit={submit}>
          {eligible.map((l) => {
            const outstanding = l.dispatchedQty - l.receivedQty;
            return (
              <div key={l.id} className={styles.line}>
                <div className={styles.lineHeader}>
                  <div>
                    <strong>{l.productName}</strong>
                    <span className={styles.muted} style={{ marginLeft: 8 }}>
                      {l.sku} · {l.baseUnit} · outstanding {outstanding}
                    </span>
                  </div>
                </div>
                <div className={styles.grid2}>
                  <div className={styles.field}>
                    <label className={styles.label}>Accepted qty</label>
                    <input className={styles.input} type="number" step="0.001" min="0"
                      value={accepted[l.id] ?? "0"}
                      onChange={(e) => setAccepted({ ...accepted, [l.id]: e.target.value })} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Damaged qty</label>
                    <input className={styles.input} type="number" step="0.001" min="0"
                      value={damaged[l.id] ?? "0"}
                      onChange={(e) => setDamaged({ ...damaged, [l.id]: e.target.value })} />
                  </div>
                </div>
              </div>
            );
          })}

          <div className={styles.field}>
            <label className={styles.label}>Receipt notes (optional)</label>
            <textarea className={styles.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : "Confirm receipt"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
