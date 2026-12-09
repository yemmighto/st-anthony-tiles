"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../transfers.module.css";
import { PieceCounter } from "../../inventory/piece-counter";
import { formatStock } from "@/lib/stock-format";

type Branch = { id: string; name: string; code: string };
type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  size: string | null;
  baseUnit: string;
  piecesPerCarton: number | null;
  product: { id: string; name: string };
};

type Line = {
  productVariantId: string;
  sku: string;
  productName: string;
  baseUnit: string;
  piecesPerCarton: number | null;
  // Legacy variants: single qty
  requestedQty: string;
  // Piece-tracked variants: dual counter
  requestedCartons: number;
  requestedPieces: number;
};

export default function NewTransferPage() {
  const router = useRouter();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sourceLocationId, setSourceLocationId] = useState("");
  const [destinationLocationId, setDestinationLocationId] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]);

  const [search, setSearch] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/branches").then((r) => r.json()).then((j) => setBranches(j.data || []));
  }, []);

  useEffect(() => {
    if (!sourceLocationId) { setVariants([]); return; }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/inventory?locationId=${sourceLocationId}&q=${encodeURIComponent(search)}`);
      const json = await res.json();
      setVariants(
        (json.data || []).map((r: {
          variant: {
            id: string;
            sku: string;
            colour: string | null;
            size: string | null;
            baseUnit: string;
            piecesPerCarton: number | null;
            product: { id: string; name: string };
          };
        }) => ({
          id: r.variant.id,
          sku: r.variant.sku,
          colour: r.variant.colour,
          size: r.variant.size,
          baseUnit: r.variant.baseUnit,
          piecesPerCarton: r.variant.piecesPerCarton ?? null,
          product: r.variant.product,
        }))
      );
    }, 200);
    return () => clearTimeout(t);
  }, [sourceLocationId, search]);

  function addVariant(v: Variant) {
    if (lines.find((l) => l.productVariantId === v.id)) return;
    setLines((ls) => [
      ...ls,
      {
        productVariantId: v.id,
        sku: v.sku,
        productName: v.product.name,
        baseUnit: v.baseUnit,
        piecesPerCarton: v.piecesPerCarton,
        requestedQty: "1",
        requestedCartons: 1,
        requestedPieces: 0,
      },
    ]);
    setSearch("");
  }

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  function removeLine(i: number) {
    setLines((ls) => ls.filter((_, idx) => idx !== i));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!sourceLocationId) { setError("Choose a source branch"); return; }
    if (!destinationLocationId) { setError("Choose a destination branch"); return; }
    if (sourceLocationId === destinationLocationId) { setError("Source and destination must differ"); return; }
    if (lines.length === 0) { setError("Add at least one product"); return; }

    setSaving(true);
    const res = await fetch("/api/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceLocationId,
        destinationLocationId,
        notes: notes || undefined,
        lines: lines.map((l) => {
          if (l.piecesPerCarton != null) {
            return {
              productVariantId: l.productVariantId,
              requestedCartons: l.requestedCartons,
              requestedPieces: l.requestedPieces,
            };
          }
          return {
            productVariantId: l.productVariantId,
            requestedQty: Number(l.requestedQty),
          };
        }),
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    router.push(`/transfers/${json.data.id}`);
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 900 }}>
      <div className={styles.header}>
        <div>
          <Link href="/transfers" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>← Back</Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>New stock transfer</h1>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Route</h2>
          </div>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>From (source) *</label>
              <select className={styles.select2} value={sourceLocationId} onChange={(e) => setSourceLocationId(e.target.value)}>
                <option value="">— Select —</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>To (destination) *</label>
              <select className={styles.select2} value={destinationLocationId} onChange={(e) => setDestinationLocationId(e.target.value)}>
                <option value="">— Select —</option>
                {branches.filter((b) => b.id !== sourceLocationId).map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label}>Notes (optional)</label>
            <textarea className={styles.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Products to transfer</h2>
          </div>

          {!sourceLocationId && (
            <div className={styles.notice}>Choose a source branch first to see available products.</div>
          )}

          {sourceLocationId && (
            <>
              <div className={styles.field}>
                <label className={styles.label}>Find product at {branches.find((b) => b.id === sourceLocationId)?.name}</label>
                <input className={styles.input} placeholder="Search by name or SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>

              <div className={styles.variantPick} style={{ marginBottom: 12 }}>
                {variants.length === 0 ? (
                  <div style={{ padding: 12, fontSize: 13, color: "var(--color-text-muted)" }}>
                    No products at this branch.
                  </div>
                ) : (
                  variants.map((v) => (
                    <div key={v.id} className={styles.variantRow} onClick={() => addVariant(v)}>
                      <strong>{v.product.name}</strong>
                      <span className={styles.muted} style={{ marginLeft: 8 }}>
                        {v.sku}
                        {v.colour ? ` · ${v.colour}` : ""}
                        {v.size ? ` · ${v.size}` : ""}
                        {` · ${v.baseUnit}`}
                        {v.piecesPerCarton ? ` (${v.piecesPerCarton}/ctn)` : ""}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {lines.map((l, i) => (
            <div key={i} className={styles.line}>
              <div className={styles.lineHeader}>
                <div>
                  <strong>{l.productName}</strong>
                  <span className={styles.muted} style={{ marginLeft: 8 }}>
                    {l.sku} · {l.baseUnit}
                    {l.piecesPerCarton ? ` (${l.piecesPerCarton}/ctn)` : ""}
                  </span>
                </div>
                <button type="button" className={styles.dangerBtn} onClick={() => removeLine(i)}>Remove</button>
              </div>
              {l.piecesPerCarton == null ? (
                <div className={styles.field}>
                  <label className={styles.label}>Quantity to request</label>
                  <input className={styles.input} type="number" step="0.001" min="0"
                    value={l.requestedQty}
                    onChange={(e) => updateLine(i, { requestedQty: e.target.value })} />
                </div>
              ) : (
                <div className={styles.field}>
                  <label className={styles.label}>Quantity to request</label>
                  <PieceCounter
                    cartons={l.requestedCartons}
                    pieces={l.requestedPieces}
                    piecesPerCarton={l.piecesPerCarton}
                    onChangeCartons={(v) => updateLine(i, { requestedCartons: v })}
                    onChangePieces={(v) => updateLine(i, { requestedPieces: v })}
                  />
                  <div className={styles.muted} style={{ marginTop: 6 }}>
                    Total: <strong>{formatStock(l.requestedCartons * l.piecesPerCarton + l.requestedPieces, l.piecesPerCarton, l.baseUnit)}</strong>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className={styles.actions}>
          <Link href="/transfers" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Saving…" : "Create transfer"}
          </button>
        </div>
      </form>
    </div>
  );
}
