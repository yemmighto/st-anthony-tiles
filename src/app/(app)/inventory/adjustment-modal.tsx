"use client";

import { useEffect, useState } from "react";
import styles from "./inventory.module.css";

type Location = { id: string; name: string; code: string; type: string };
type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  size: string | null;
  baseUnit: string;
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
  const [quantityDelta, setQuantityDelta] = useState("");
  const [reason, setReason] = useState("");
  const [allowNegative, setAllowNegative] = useState(false);

  const [variantQuery, setVariantQuery] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await fetch(`/api/product-variants?q=${encodeURIComponent(variantQuery)}`);
      const json = await res.json();
      setVariants(json.data || []);
    }, 180);
    return () => clearTimeout(t);
  }, [variantQuery]);

  const selected = variants.find((v) => v.id === variantId);
  const deltaNum = Number(quantityDelta);
  const deltaValid = Number.isFinite(deltaNum) && deltaNum !== 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!locationId) { setError("Pick a branch"); return; }
    if (!variantId) { setError("Pick a product variant"); return; }
    if (!deltaValid) { setError("Quantity change must be a non-zero number"); return; }
    if (reason.trim().length < 3) { setError("Reason must be at least 3 characters"); return; }

    setSaving(true);
    const res = await fetch("/api/stock-adjustments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationId,
        productVariantId: variantId,
        quantityDelta: deltaNum,
        reason: reason.trim(),
        allowNegative,
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed to post adjustment"); return; }
    onSaved();
  }

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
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
                <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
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
                  className={`${styles.variantRow} ${variantId === v.id ? styles.selected : ""}`}
                  onClick={() => setVariantId(v.id)}
                >
                  <strong>{v.product.name}</strong>
                  <span className={styles.muted} style={{ marginLeft: 8 }}>
                    <span className={styles.code}>{v.sku}</span>
                    {v.colour ? ` · ${v.colour}` : ""}
                    {v.size ? ` · ${v.size}` : ""}
                    {` · ${v.baseUnit}`}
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
                {deltaNum > 0
                  ? `+${deltaNum} will be added to on-hand`
                  : `${deltaNum} will be deducted from on-hand`}
              </div>
            )}
          </div>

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
