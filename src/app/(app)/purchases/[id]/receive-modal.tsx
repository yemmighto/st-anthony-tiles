"use client";

import { useState } from "react";
import styles from "../purchases.module.css";

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  outstandingQty: number;
  unitCost: number;
};

export default function ReceiveModal({
  poId,
  lines,
  onClose,
  onSaved,
}: {
  poId: string;
  lines: Line[];
  onClose: () => void;
  onSaved: (receiptId: string) => void;
}) {
  const eligible = lines.filter((l) => l.outstandingQty > 0);

  const [accepted, setAccepted] = useState<Record<string, string>>(
    Object.fromEntries(eligible.map((l) => [l.id, String(l.outstandingQty)]))
  );
  const [damaged, setDamaged] = useState<Record<string, string>>(
    Object.fromEntries(eligible.map((l) => [l.id, "0"]))
  );
  const [extraCost, setExtraCost] = useState("0");
  const [extraCostMethod, setExtraCostMethod] = useState<"by_value" | "by_qty">("by_value");
  const [extraCostNotes, setExtraCostNotes] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const submitted = eligible
      .map((l) => ({
        purchaseOrderLineId: l.id,
        acceptedQty: Number(accepted[l.id] || 0),
        damagedQty: Number(damaged[l.id] || 0),
      }))
      .filter((l) => l.acceptedQty > 0 || l.damagedQty > 0);

    if (submitted.length === 0) {
      setError("Enter received quantities");
      return;
    }

    setSaving(true);
    const res = await fetch("/api/goods-receipts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purchaseOrderId: poId,
        notes: notes || undefined,
        extraCostAmount: Number(extraCost) || 0,
        extraCostMethod,
        extraCostNotes: extraCostNotes || undefined,
        lines: submitted,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed");
      return;
    }
    onSaved(json.data.id);
  }

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: "fixed", inset: 0, background: "rgba(16,24,40,0.5)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 100, padding: 16,
      }}
    >
      <div style={{
        background: "white", borderRadius: 16, padding: 24, width: "100%",
        maxWidth: 620, maxHeight: "92vh", overflowY: "auto",
        boxShadow: "0 20px 40px rgba(16,24,40,0.2)",
      }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>Receive goods</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Only <strong>accepted</strong> quantities increase stock. Damage is recorded separately.
        </div>

        <form onSubmit={submit}>
          {eligible.map((l) => (
            <div key={l.id} className={styles.line}>
              <div className={styles.lineHeader}>
                <div>
                  <strong>{l.productName}</strong>
                  <span className={styles.muted} style={{ marginLeft: 8 }}>
                    {l.sku} · {l.baseUnit} · outstanding {l.outstandingQty}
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
          ))}

          <div className={styles.card} style={{ marginTop: 16 }}>
            <div className={styles.cardHeader}>
              <h3 className={styles.cardTitle}>Additional costs (landed cost)</h3>
            </div>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <label className={styles.label}>Extra cost amount (₦)</label>
                <input className={styles.input} type="number" step="0.01" min="0"
                  value={extraCost} onChange={(e) => setExtraCost(e.target.value)}
                  placeholder="e.g. transport" />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Allocation method</label>
                <select className={styles.select} value={extraCostMethod}
                  onChange={(e) => setExtraCostMethod(e.target.value as "by_value" | "by_qty")}>
                  <option value="by_value">By value (qty × unit cost)</option>
                  <option value="by_qty">By quantity</option>
                </select>
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Cost notes (optional)</label>
              <input className={styles.input} value={extraCostNotes}
                onChange={(e) => setExtraCostNotes(e.target.value)}
                placeholder="e.g. Truck from Lagos depot" />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Receipt notes (optional)</label>
            <textarea className={styles.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : "Save receipt (pending)"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
