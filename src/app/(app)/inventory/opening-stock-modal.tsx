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

export default function OpeningStockModal({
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
  const [quantity, setQuantity] = useState("");
  const [cartons, setCartons] = useState(0);
  const [pieces, setPieces] = useState(0);
  const [notes, setNotes] = useState("");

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

  useEffect(() => {
    setCartons(0);
    setPieces(0);
    setQuantity("");
  }, [variantId]);

  const computedQty = isPieceTracked
    ? cartons * (ppc as number) + pieces
    : Number(quantity);
  const qtyValid = Number.isFinite(computedQty) && computedQty > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!variantId) { setError("Pick a product variant"); return; }
    if (!locationId) { setError("Pick a branch"); return; }
    if (!qtyValid) { setError("Quantity must be > 0"); return; }

    setSaving(true);
    const res = await fetch("/api/inventory/opening", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationId,
        productVariantId: variantId,
        quantity: computedQty,
        notes,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed");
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
        <h2 className={styles.modalTitle}>Add opening stock</h2>
        {error && <div className={styles.error}>{error}</div>}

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
            </div>
          )}

          {isPieceTracked && ppc != null ? (
            <div className={styles.field} style={{ marginTop: 12 }}>
              <PieceCounter
                cartons={cartons}
                pieces={pieces}
                piecesPerCarton={ppc}
                onChangeCartons={setCartons}
                onChangePieces={setPieces}
              />
              {computedQty > 0 && (
                <div className={styles.muted} style={{ marginTop: 6 }}>
                  Will add{" "}
                  <strong>{formatStock(computedQty, ppc, selected?.baseUnit ?? "carton")}</strong>{" "}
                  to opening stock
                </div>
              )}
            </div>
          ) : (
            <div className={styles.field} style={{ marginTop: 12 }}>
              <label className={styles.label}>Quantity</label>
              <input
                className={styles.input}
                type="number"
                step="0.001"
                min="0.001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 100"
              />
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.label}>Notes (optional)</label>
            <textarea
              className={styles.textarea}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Opening count from physical stock take"
            />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Posting…" : "Post opening stock"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
