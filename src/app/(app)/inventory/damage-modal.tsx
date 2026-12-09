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

export default function DamageModal({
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
  const [reason, setReason] = useState("");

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
    if (!locationId) { setError("Pick a branch"); return; }
    if (!variantId) { setError("Pick a product variant"); return; }
    if (!qtyValid) { setError("Quantity must be greater than zero"); return; }
    if (reason.trim().length < 3) {
      setError("Reason must be at least 3 characters");
      return;
    }

    setSaving(true);
    const res = await fetch("/api/damages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationId,
        productVariantId: variantId,
        quantity: computedQty,
        reason: reason.trim(),
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(json?.error?.message || "Failed to record damage");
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
        <h2 className={styles.modalTitle}>Record damaged / broken stock</h2>

        {error && <div className={styles.error}>{error}</div>}

        <div className={styles.notice} style={{ fontSize: 12 }}>
          Damaged tiles are <strong>removed from sellable stock</strong>. The ledger
          records the loss against your user so it can be traced and investigated.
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
                  Will remove{" "}
                  <strong>{formatStock(computedQty, ppc, selected?.baseUnit ?? "carton")}</strong>{" "}
                  from on-hand
                </div>
              )}
            </div>
          ) : (
            <div className={styles.field} style={{ marginTop: 12 }}>
              <label className={styles.label}>Quantity damaged *</label>
              <input
                className={styles.input}
                type="number"
                step="0.001"
                min="0.001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 2"
              />
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.label}>Reason *</label>
            <textarea
              className={styles.textarea}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Cracked during loading, broken on shelf"
            />
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primaryBtn} disabled={saving}>
              {saving ? "Recording…" : "Record damage"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
