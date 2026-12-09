"use client";

import { useEffect, useState } from "react";
import styles from "./inventory.module.css";
import { PieceCounter } from "./piece-counter";
import { formatStock } from "@/lib/stock-format";

type Location = { id: string; name: string; code: string; type: string };
type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  size: string | null;
  baseUnit: string;
  piecesPerCarton: number | null;
  product: { id: string; name: string };
};

export default function AdjustmentModal({
  locations,
  onClose,
  onSaved,
}: {
  locations: Location[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [variantId, setVariantId] = useState("");

  // Legacy single-input state
  const [quantityDelta, setQuantityDelta] = useState("");

  // Piece-tracked state
  const [sign, setSign] = useState<1 | -1>(1);
  const [cartons, setCartons] = useState(0);
  const [pieces, setPieces] = useState(0);

  const [currentStock, setCurrentStock] = useState<number | null>(null);

  const [reason, setReason] = useState("");
  const [allowNegative, setAllowNegative] = useState(false);
  const [variantQuery, setVariantQuery] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await fetch(
        `/api/product-variants?q=${encodeURIComponent(variantQuery)}`
      );
      const json = await res.json();
      setVariants(json.data || []);
    }, 180);
    return () => clearTimeout(t);
  }, [variantQuery]);

  const selected = variants.find((v) => v.id === variantId);
  const ppc: number | null = selected?.piecesPerCarton ?? null;
  const isPieceTracked = ppc != null && ppc > 0;

  // Fetch current stock for selected variant + branch
  useEffect(() => {
    setCurrentStock(null);
    if (!variantId || !locationId) return;
    let cancelled = false;
    (async () => {
      const res = await fetch(
        `/api/inventory?variantId=${variantId}&locationId=${locationId}`
      );
      const json = await res.json();
      if (cancelled) return;
      const row = (json.data || [])[0];
      setCurrentStock(row ? Number(row.onHand) : 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [variantId, locationId]);

  // Reset counters when variant changes
  useEffect(() => {
    setCartons(0);
    setPieces(0);
    setQuantityDelta("");
    setSign(1);
  }, [variantId]);

  const computedDelta = isPieceTracked
    ? sign * (cartons * (ppc as number) + pieces)
    : Number(quantityDelta);
  const deltaValid = Number.isFinite(computedDelta) && computedDelta !== 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!locationId) { setError("Pick a branch"); return; }
    if (!variantId) { setError("Pick a product variant"); return; }
    if (!deltaValid) { setError("Quantity change must be a non-zero number"); return; }
    if (reason.trim().length < 3) {
      setError("Reason must be at least 3 characters");
      return;
    }

    setSaving(true);
    const res = await fetch("/api/stock-adjustments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationId,
        productVariantId: variantId,
        quantityDelta: computedDelta,
        reason: reason.trim(),
        allowNegative,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to post adjustment");
      return;
    }
    onSaved();
  }

  return (
    <div
      className={styles.overlay}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>Manual stock adjustment</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice} style={{ fontSize: 12 }}>
          Use this only for corrections outside a stock count. Every adjustment
          is written to the stock ledger and the audit log with your user.
        </div>

        <form onSubmit={submit}>
          <div className={styles.field}>
            <label className={styles.label}>Branch</label>
            <select
              className={styles.select}
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
            >
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.code})
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Find product variant</label>
            <input
              className={styles.input}
              placeholder="Search by name or SKU…"
              value={variantQuery}
              onChange={(e) => setVariantQuery(e.target.value)}
            />
          </div>

          <div className={styles.variantPick}>
            {variants.length === 0 ? (
              <div style={{ padding: 12, color: "var(--color-text-muted)", fontSize: 13 }}>
                No variants match.
              </div>
            ) : (
              variants.map((v) => (
                <div
                  key={v.id}
                  className={`${styles.variantRow} ${
                    variantId === v.id ? styles.selected : ""
                  }`}
                  onClick={() => setVariantId(v.id)}
                >
                  <strong>{v.product.name}</strong>
                  <span className={styles.muted} style={{ marginLeft: 8 }}>
                    <span className={styles.code}>{v.sku}</span>
                    {v.colour ? ` · ${v.colour}` : ""}
                    {v.size ? ` · ${v.size}` : ""}
                    {` · ${v.baseUnit}`}
                    {v.piecesPerCarton ? ` (${v.piecesPerCarton}/ctn)` : ""}
                  </span>
                </div>
              ))
            )}
          </div>

          {selected && (
            <div className={styles.muted} style={{ marginTop: 8, marginBottom: 12 }}>
              Selected: <strong>{selected.product.name}</strong> — {selected.sku}
              {currentStock != null && (
                <>
                  {" · Current: "}
                  <strong>{formatStock(currentStock, ppc, selected.baseUnit)}</strong>
                </>
              )}
            </div>
          )}

          {isPieceTracked && ppc != null ? (
            <>
              <div className={styles.field} style={{ marginTop: 12 }}>
                <label className={styles.label}>Direction</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className={sign === 1 ? styles.primaryBtn : styles.secondaryBtn}
                    onClick={() => setSign(1)}
                    style={{ flex: 1 }}
                  >
                    + Add
                  </button>
                  <button
                    type="button"
                    className={sign === -1 ? styles.primaryBtn : styles.secondaryBtn}
                    onClick={() => setSign(-1)}
                    style={{ flex: 1 }}
                  >
                    − Remove
                  </button>
                </div>
              </div>

              <div className={styles.field} style={{ marginTop: 12 }}>
                <PieceCounter
                  cartons={cartons}
                  pieces={pieces}
                  piecesPerCarton={ppc}
                  onChangeCartons={setCartons}
                  onChangePieces={setPieces}
                />
                {deltaValid && (
                  <div className={styles.muted} style={{ marginTop: 6 }}>
                    {sign > 0 ? "+" : "−"}
                    {formatStock(
                      cartons * ppc + pieces,
                      ppc,
                      selected?.baseUnit ?? "carton"
                    )}{" "}
                    will be {sign > 0 ? "added to" : "deducted from"} on-hand
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className={styles.field} style={{ marginTop: 12 }}>
              <label className={styles.label}>
                Quantity change (positive to add, negative to remove)
              </label>
              <input
                className={styles.input}
                type="number"
                step="0.001"
                value={quantityDelta}
                onChange={(e) => setQuantityDelta(e.target.value)}
                placeholder="e.g. 5 or -3"
              />
              {deltaValid && (
                <div className={styles.muted} style={{ marginTop: 4 }}>
                  {computedDelta > 0
                    ? `+${computedDelta} will be added to on-hand`
                    : `${computedDelta} will be deducted from on-hand`}
                </div>
              )}
            </div>
          )}

          {currentStock != null && deltaValid && (
            <div className={styles.muted} style={{ marginTop: 4 }}>
              After:{" "}
              <strong>
                {formatStock(
                  currentStock + computedDelta,
                  ppc,
                  selected?.baseUnit ?? "carton"
                )}
              </strong>
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.label}>Reason *</label>
            <textarea
              className={styles.textarea}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Correction for mis-scanned carton"
            />
          </div>

          <label className={styles.checkboxRow} style={{ marginBottom: 8 }}>
            <input
              type="checkbox"
              checked={allowNegative}
              onChange={(e) => setAllowNegative(e.target.checked)}
            />
            Allow negative on-hand (use only for data corrections)
          </label>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Posting…" : "Post adjustment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
