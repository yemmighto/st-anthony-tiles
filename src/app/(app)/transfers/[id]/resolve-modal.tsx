"use client";

import { useState } from "react";
import styles from "../transfers.module.css";
import { PieceCounter } from "../../inventory/piece-counter";
import { formatStock } from "@/lib/stock-format";

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  dispatchedQty: number;
  receivedQty: number;
  piecesPerCarton: number | null;
};

type Qty = { cartons: number; pieces: number; legacy: string };

function initQty(outstanding: number, ppc: number | null): Qty {
  if (ppc != null && ppc > 0) {
    return { cartons: Math.floor(outstanding / ppc), pieces: outstanding % ppc, legacy: "" };
  }
  return { cartons: 0, pieces: 0, legacy: String(outstanding) };
}

export default function ResolveModal({
  transferId,
  lines,
  onClose,
  onSaved,
}: {
  transferId: string;
  lines: Line[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const outstanding = lines
    .map((l) => ({ ...l, outstanding: l.dispatchedQty - l.receivedQty }))
    .filter((l) => l.outstanding > 0);

  const [outcome, setOutcome] = useState<"subsequent_receipt" | "damage" | "loss_adjustment">("damage");
  const [reason, setReason] = useState("");
  const [quantities, setQuantities] = useState<Record<string, Qty>>(
    Object.fromEntries(
      outstanding.map((l) => [l.id, initQty(l.outstanding, l.piecesPerCarton)])
    )
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(id: string, patch: Partial<Qty>) {
    setQuantities((q) => ({ ...q, [id]: { ...q[id], ...patch } }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 3) { setError("Provide a reason (at least 3 characters)"); return; }
    setError(null);

    const payload: {
      outcome: typeof outcome;
      reason: string;
      lines?: Record<string, unknown>[];
    } = { outcome, reason: reason.trim() };

    if (outcome === "subsequent_receipt") {
      const arr: Record<string, unknown>[] = [];
      for (const l of outstanding) {
        const q = quantities[l.id];
        if (l.piecesPerCarton != null) {
          const total = q.cartons * l.piecesPerCarton + q.pieces;
          if (total <= 0) continue;
          arr.push({
            transferLineId: l.id,
            qtyCartons: q.cartons,
            qtyPieces: q.pieces,
          });
        } else {
          const total = Number(q.legacy || 0);
          if (total <= 0) continue;
          arr.push({ transferLineId: l.id, qty: total });
        }
      }
      if (arr.length === 0) { setError("Enter quantities for subsequent receipt"); return; }
      payload.lines = arr;
    }

    setSaving(true);
    const res = await fetch(`/api/transfers/${transferId}/resolve-discrepancy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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
        maxWidth: 640, maxHeight: "92vh", overflowY: "auto",
        boxShadow: "0 20px 40px rgba(16,24,40,0.2)" }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>Resolve discrepancy</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Outstanding:{" "}
          <strong>
            {outstanding.map((l) => formatStock(l.outstanding, l.piecesPerCarton, l.baseUnit)).join(", ")}
          </strong>
        </div>

        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Outcome</label>
            <select className={styles.select2} value={outcome}
              onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
              <option value="subsequent_receipt">Received later (subsequent receipt)</option>
              <option value="damage">Damaged / broken</option>
              <option value="loss_adjustment">Lost / shrinkage</option>
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Reason *</label>
            <textarea className={styles.textarea} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder="Describe what happened…" />
          </div>

          {outcome === "subsequent_receipt" && (
            <div style={{ marginTop: 12 }}>
              <div className={styles.label} style={{ marginBottom: 8 }}>Quantity to receive now</div>
              {outstanding.map((l) => {
                const q = quantities[l.id];
                return (
                  <div key={l.id} className={styles.line}>
                    <div className={styles.lineHeader}>
                      <div>
                        <strong>{l.productName}</strong>
                        <span className={styles.muted} style={{ marginLeft: 8 }}>
                          {l.sku} · outstanding{" "}
                          {formatStock(l.outstanding, l.piecesPerCarton, l.baseUnit)}
                        </span>
                      </div>
                    </div>
                    {l.piecesPerCarton == null ? (
                      <input className={styles.input} type="number" step="0.001" min="0"
                        value={q.legacy}
                        onChange={(e) => update(l.id, { legacy: e.target.value })} />
                    ) : (
                      <PieceCounter
                        cartons={q.cartons}
                        pieces={q.pieces}
                        piecesPerCarton={l.piecesPerCarton}
                        onChangeCartons={(v) => update(l.id, { cartons: v })}
                        onChangePieces={(v) => update(l.id, { pieces: v })}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Resolving…" : "Resolve"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
