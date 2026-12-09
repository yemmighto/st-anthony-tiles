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
  dispatchedQty: number; // pieces for piece-tracked, base units otherwise
  receivedQty: number;
  piecesPerCarton: number | null;
};

type Qty = { cartons: number; pieces: number; legacy: string };

function initQty(outstanding: number, ppc: number | null): Qty {
  if (ppc != null && ppc > 0) {
    return {
      cartons: Math.floor(outstanding / ppc),
      pieces: outstanding % ppc,
      legacy: "",
    };
  }
  return { cartons: 0, pieces: 0, legacy: String(outstanding) };
}

function initZero(): Qty {
  return { cartons: 0, pieces: 0, legacy: "0" };
}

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

  const [accepted, setAccepted] = useState<Record<string, Qty>>(
    Object.fromEntries(
      eligible.map((l) => [l.id, initQty(l.dispatchedQty - l.receivedQty, l.piecesPerCarton)])
    )
  );
  const [damaged, setDamaged] = useState<Record<string, Qty>>(
    Object.fromEntries(eligible.map((l) => [l.id, initZero()]))
  );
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

    const payload: Record<string, unknown>[] = [];
    for (const l of eligible) {
      const a = accepted[l.id];
      const d = damaged[l.id];
      if (l.piecesPerCarton != null) {
        const ppc = l.piecesPerCarton;
        if (a.pieces >= ppc || d.pieces >= ppc) {
          setError(`${l.sku}: pieces must be 0–${ppc - 1}`);
          return;
        }
        const acceptedTotal = a.cartons * ppc + a.pieces;
        const damagedTotal = d.cartons * ppc + d.pieces;
        const outstanding = l.dispatchedQty - l.receivedQty;
        if (acceptedTotal + damagedTotal > outstanding + 0.001) {
          setError(
            `${l.sku}: accepted + damaged (${acceptedTotal + damagedTotal}) exceeds outstanding (${formatStock(outstanding, ppc, l.baseUnit)})`
          );
          return;
        }
        if (acceptedTotal + damagedTotal === 0) continue;
        payload.push({
          transferLineId: l.id,
          acceptedCartons: a.cartons,
          acceptedPieces: a.pieces,
          damagedCartons: d.cartons,
          damagedPieces: d.pieces,
        });
      } else {
        const acc = Number(a.legacy || 0);
        const dmg = Number(d.legacy || 0);
        if (acc + dmg === 0) continue;
        payload.push({
          transferLineId: l.id,
          acceptedQty: acc,
          damagedQty: dmg,
        });
      }
    }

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
        maxWidth: 640, maxHeight: "92vh", overflowY: "auto",
        boxShadow: "0 20px 40px rgba(16,24,40,0.2)" }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 20px 0" }}>Receive at {destinationName}</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice}>
          Only <strong>accepted</strong> quantities increase destination stock. Short/partial receipts leave the remaining quantity as an outstanding discrepancy.
        </div>

        <form onSubmit={submit}>
          {eligible.map((l) => {
            const outstanding = l.dispatchedQty - l.receivedQty;
            const a = accepted[l.id];
            const d = damaged[l.id];
            return (
              <div key={l.id} className={styles.line}>
                <div className={styles.lineHeader}>
                  <div>
                    <strong>{l.productName}</strong>
                    <span className={styles.muted} style={{ marginLeft: 8 }}>
                      {l.sku} · {l.baseUnit}
                      {l.piecesPerCarton ? ` (${l.piecesPerCarton}/ctn)` : ""}
                      {" · outstanding "}
                      {formatStock(outstanding, l.piecesPerCarton, l.baseUnit)}
                    </span>
                  </div>
                </div>
                {l.piecesPerCarton == null ? (
                  <div className={styles.grid2}>
                    <div className={styles.field}>
                      <label className={styles.label}>Accepted qty</label>
                      <input className={styles.input} type="number" step="0.001" min="0"
                        value={a.legacy}
                        onChange={(e) => updateAccepted(l.id, { legacy: e.target.value })} />
                    </div>
                    <div className={styles.field}>
                      <label className={styles.label}>Damaged qty</label>
                      <input className={styles.input} type="number" step="0.001" min="0"
                        value={d.legacy}
                        onChange={(e) => updateDamaged(l.id, { legacy: e.target.value })} />
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Accepted</div>
                    <PieceCounter
                      cartons={a.cartons}
                      pieces={a.pieces}
                      piecesPerCarton={l.piecesPerCarton}
                      onChangeCartons={(v) => updateAccepted(l.id, { cartons: v })}
                      onChangePieces={(v) => updateAccepted(l.id, { pieces: v })}
                    />
                    <div style={{ fontSize: 12, fontWeight: 600, marginTop: 10, marginBottom: 6 }}>Damaged</div>
                    <PieceCounter
                      cartons={d.cartons}
                      pieces={d.pieces}
                      piecesPerCarton={l.piecesPerCarton}
                      onChangeCartons={(v) => updateDamaged(l.id, { cartons: v })}
                      onChangePieces={(v) => updateDamaged(l.id, { pieces: v })}
                    />
                  </>
                )}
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
