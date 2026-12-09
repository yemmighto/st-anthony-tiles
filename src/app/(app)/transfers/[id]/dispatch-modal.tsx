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
  requestedQty: number; // in pieces for piece-tracked, base units otherwise
  piecesPerCarton: number | null;
};

type Qty = { cartons: number; pieces: number; legacy: string };

function initQty(requested: number, ppc: number | null): Qty {
  if (ppc != null && ppc > 0) {
    return {
      cartons: Math.floor(requested / ppc),
      pieces: requested % ppc,
      legacy: "",
    };
  }
  return { cartons: 0, pieces: 0, legacy: String(requested) };
}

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
  const [quantities, setQuantities] = useState<Record<string, Qty>>(
    Object.fromEntries(lines.map((l) => [l.id, initQty(l.requestedQty, l.piecesPerCarton)]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(id: string, patch: Partial<Qty>) {
    setQuantities((q) => ({ ...q, [id]: { ...q[id], ...patch } }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const payload = lines
      .map((l) => {
        const q = quantities[l.id];
        if (l.piecesPerCarton != null) {
          return {
            lineId: l.id,
            dispatchedCartons: q.cartons,
            dispatchedPieces: q.pieces,
            _total: q.cartons * l.piecesPerCarton + q.pieces,
          };
        }
        return {
          lineId: l.id,
          dispatchedQty: Number(q.legacy || 0),
          _total: Number(q.legacy || 0),
        };
      })
      .filter((p) => p._total > 0)
      .map(({ _total, ...rest }) => rest);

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
        maxWidth: 640, maxHeight: "92vh", overflowY: "auto",
        boxShadow: "0 20px 40px rgba(16,24,40,0.2)" }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>Dispatch from {sourceName}</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Dispatched quantities <strong>leave source stock immediately</strong> and are tracked as in-transit until received.
        </div>

        <form onSubmit={submit}>
          {lines.map((l) => {
            const q = quantities[l.id];
            return (
              <div key={l.id} className={styles.line}>
                <div className={styles.lineHeader}>
                  <div>
                    <strong>{l.productName}</strong>
                    <span className={styles.muted} style={{ marginLeft: 8 }}>
                      {l.sku} · {l.baseUnit}
                      {l.piecesPerCarton ? ` (${l.piecesPerCarton}/ctn)` : ""}
                      {" · requested "}
                      {formatStock(l.requestedQty, l.piecesPerCarton, l.baseUnit)}
                    </span>
                  </div>
                </div>
                {l.piecesPerCarton == null ? (
                  <div className={styles.field}>
                    <label className={styles.label}>Dispatched qty</label>
                    <input className={styles.input} type="number" step="0.001" min="0"
                      value={q.legacy}
                      onChange={(e) => update(l.id, { legacy: e.target.value })} />
                  </div>
                ) : (
                  <div className={styles.field}>
                    <label className={styles.label}>Dispatched qty</label>
                    <PieceCounter
                      cartons={q.cartons}
                      pieces={q.pieces}
                      piecesPerCarton={l.piecesPerCarton}
                      onChangeCartons={(v) => update(l.id, { cartons: v })}
                      onChangePieces={(v) => update(l.id, { pieces: v })}
                    />
                    <div className={styles.muted} style={{ marginTop: 6 }}>
                      Total: <strong>{formatStock(q.cartons * l.piecesPerCarton + q.pieces, l.piecesPerCarton, l.baseUnit)}</strong>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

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
