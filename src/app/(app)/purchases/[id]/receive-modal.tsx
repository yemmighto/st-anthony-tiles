"use client";

import { useState } from "react";
import styles from "../purchases.module.css";
import { PieceCounter } from "../../inventory/piece-counter";
import { formatStock } from "@/lib/stock-format";

type Line = {
  id: string;
  productName: string;
  sku: string;
  baseUnit: string;
  outstandingQty: number; // in pieces for piece-tracked, base units otherwise
  unitCost: number; // per carton for piece-tracked, per base unit otherwise
  piecesPerCarton: number | null;
};

type Qty = { cartons: number; pieces: number; legacy: number };

function initQty(outstanding: number, ppc: number | null): Qty {
  if (ppc != null && ppc > 0) {
    return {
      cartons: Math.floor(outstanding / ppc),
      pieces: outstanding % ppc,
      legacy: 0,
    };
  }
  return { cartons: 0, pieces: 0, legacy: outstanding };
}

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

  const [accepted, setAccepted] = useState<Record<string, Qty>>(
    Object.fromEntries(
      eligible.map((l) => [l.id, initQty(l.outstandingQty, l.piecesPerCarton)])
    )
  );
  const [damaged, setDamaged] = useState<Record<string, Qty>>(
    Object.fromEntries(eligible.map((l) => [l.id, initQty(0, l.piecesPerCarton)]))
  );
  const [extraCost, setExtraCost] = useState("0");
  const [extraCostMethod, setExtraCostMethod] = useState<"by_value" | "by_qty">("by_value");
  const [extraCostNotes, setExtraCostNotes] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateAccepted(id: string, patch: Partial<Qty>) {
    setAccepted((a) => ({ ...a, [id]: { ...a[id], ...patch } }));
  }
  function updateDamaged(id: string, patch: Partial<Qty>) {
    setDamaged((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Validate + build payload
    const submitted: Record<string, unknown>[] = [];
    for (const l of eligible) {
      const a = accepted[l.id];
      const d = damaged[l.id];

      if (l.piecesPerCarton != null) {
        const ppc = l.piecesPerCarton;
        if (a.pieces >= ppc || d.pieces >= ppc) {
          setError(
            `${l.sku}: pieces must be 0–${ppc - 1} per entry`
          );
          return;
        }
        const acceptedTotal = a.cartons * ppc + a.pieces;
        if (acceptedTotal > l.outstandingQty) {
          setError(
            `${l.sku}: cannot accept more than outstanding (${formatStock(l.outstandingQty, ppc, l.baseUnit)})`
          );
          return;
        }
        if (acceptedTotal + d.cartons * ppc + d.pieces === 0) continue;
        submitted.push({
          purchaseOrderLineId: l.id,
          acceptedCartons: a.cartons,
          acceptedPieces: a.pieces,
          damagedCartons: d.cartons,
          damagedPieces: d.pieces,
        });
      } else {
        if (a.legacy + d.legacy === 0) continue;
        submitted.push({
          purchaseOrderLineId: l.id,
          acceptedQty: a.legacy,
          damagedQty: d.legacy,
        });
      }
    }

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
        maxWidth: 640, maxHeight: "92vh", overflowY: "auto",
        boxShadow: "0 20px 40px rgba(16,24,40,0.2)",
      }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>Receive goods</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Only <strong>accepted</strong> quantities increase stock. Damage is recorded separately.
        </div>

        <form onSubmit={submit}>
          {eligible.map((l) => {
            const isPiece = l.piecesPerCarton != null;
            const ppc = l.piecesPerCarton ?? 0;
            return (
              <div key={l.id} className={styles.line}>
                <div className={styles.lineHeader}>
                  <div>
                    <strong>{l.productName}</strong>
                    <span className={styles.muted} style={{ marginLeft: 8 }}>
                      {l.sku} · {l.baseUnit}
                      {isPiece ? ` (${ppc}/ctn)` : ""}
                      {" · outstanding "}
                      {formatStock(l.outstandingQty, l.piecesPerCarton, l.baseUnit)}
                    </span>
                  </div>
                </div>
                {isPiece ? (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Accepted</div>
                    <PieceCounter
                      cartons={accepted[l.id].cartons}
                      pieces={accepted[l.id].pieces}
                      piecesPerCarton={ppc}
                      onChangeCartons={(v) => updateAccepted(l.id, { cartons: v })}
                      onChangePieces={(v) => updateAccepted(l.id, { pieces: v })}
                    />
                    <div style={{ fontSize: 12, fontWeight: 600, marginTop: 10, marginBottom: 6 }}>Damaged</div>
                    <PieceCounter
                      cartons={damaged[l.id].cartons}
                      pieces={damaged[l.id].pieces}
                      piecesPerCarton={ppc}
                      onChangeCartons={(v) => updateDamaged(l.id, { cartons: v })}
                      onChangePieces={(v) => updateDamaged(l.id, { pieces: v })}
                    />
                  </>
                ) : (
                  <div className={styles.grid2}>
                    <div className={styles.field}>
                      <label className={styles.label}>Accepted qty</label>
                      <input
                        className={styles.input}
                        type="number"
                        step="0.001"
                        min="0"
                        value={accepted[l.id].legacy}
                        onChange={(e) =>
                          updateAccepted(l.id, { legacy: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Damaged qty</label>
                      <input
                        className={styles.input}
                        type="number"
                        step="0.001"
                        min="0"
                        value={damaged[l.id].legacy}
                        onChange={(e) =>
                          updateDamaged(l.id, { legacy: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div className={styles.card} style={{ marginTop: 16 }}>
            <div className={styles.cardHeader}>
              <h3 className={styles.cardTitle}>Additional costs (landed cost)</h3>
            </div>
            <div className={styles.grid2}>
              <div className={styles.field}>
                <label className={styles.label}>Extra cost amount (₦)</label>
                <input
                  className={styles.input}
                  type="number"
                  step="0.01"
                  min="0"
                  value={extraCost}
                  onChange={(e) => setExtraCost(e.target.value)}
                  placeholder="e.g. transport"
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Allocation method</label>
                <select
                  className={styles.select}
                  value={extraCostMethod}
                  onChange={(e) =>
                    setExtraCostMethod(e.target.value as "by_value" | "by_qty")
                  }
                >
                  <option value="by_value">By value (qty × unit cost)</option>
                  <option value="by_qty">By quantity</option>
                </select>
              </div>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Cost notes (optional)</label>
              <input
                className={styles.input}
                value={extraCostNotes}
                onChange={(e) => setExtraCostNotes(e.target.value)}
                placeholder="e.g. Truck from Lagos depot"
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Receipt notes (optional)</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Saving…" : "Save receipt (pending)"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
