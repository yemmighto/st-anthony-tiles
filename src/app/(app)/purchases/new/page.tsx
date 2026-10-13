"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "../purchases.module.css";
import { formatNaira } from "@/lib/utils";

type Supplier = { id: string; name: string };
type Branch = { id: string; name: string; code: string };
type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  size: string | null;
  baseUnit: string;
  product: { id: string; name: string };
};

type Line = {
  productVariantId: string;
  sku: string;
  productName: string;
  baseUnit: string;
  orderedQty: string;
  unitCost: string;
};

export default function NewPurchasePage() {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);

  const [supplierId, setSupplierId] = useState("");
  const [destinationLocationId, setDestinationLocationId] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]);

  const [search, setSearch] = useState("");
  const [variants, setVariants] = useState<Variant[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/suppliers").then((r) => r.json()).then((j) => setSuppliers(j.data || []));
    fetch("/api/branches").then((r) => r.json()).then((j) => setBranches(j.data || []));
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await fetch(`/api/product-variants?q=${encodeURIComponent(search)}`);
      const json = await res.json();
      setVariants(json.data || []);
    }, 180);
    return () => clearTimeout(t);
  }, [search]);

  function addVariant(v: Variant) {
    setLines((ls) => [
      ...ls,
      {
        productVariantId: v.id,
        sku: v.sku,
        productName: v.product.name,
        baseUnit: v.baseUnit,
        orderedQty: "1",
        unitCost: "0",
      },
    ]);
    setSearch("");
    setVariants([]);
  }

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  function removeLine(i: number) {
    setLines((ls) => ls.filter((_, idx) => idx !== i));
  }

  const total = lines.reduce(
    (s, l) => s + (Number(l.orderedQty) || 0) * (Number(l.unitCost) || 0),
    0
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!supplierId) { setError("Choose a supplier"); return; }
    if (!destinationLocationId) { setError("Choose a destination"); return; }
    if (lines.length === 0) { setError("Add at least one product line"); return; }

    setSaving(true);
    const res = await fetch("/api/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId,
        destinationLocationId,
        notes: notes || undefined,
        lines: lines.map((l) => ({
          productVariantId: l.productVariantId,
          orderedQty: Number(l.orderedQty),
          unitCost: Number(l.unitCost),
        })),
      }),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) { setError(json?.error?.message || "Failed"); return; }
    router.push(`/purchases/${json.data.id}`);
    router.refresh();
  }

  return (
    <div className={styles.page} style={{ maxWidth: 900 }}>
      <div className={styles.header}>
        <div>
          <Link href="/purchases" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12 }}>
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>New purchase order</h1>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Order details</h2>
          </div>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Supplier *</label>
              <select className={styles.select} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">— Select —</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Deliver to *</label>
              <select className={styles.select} value={destinationLocationId} onChange={(e) => setDestinationLocationId(e.target.value)}>
                <option value="">— Select —</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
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
            <h2 className={styles.cardTitle}>Products</h2>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Find product variant</label>
            <input className={styles.input} placeholder="Search by name or SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          {search && (
            <div className={styles.variantPick} style={{ marginBottom: 12 }}>
              {variants.length === 0 ? (
                <div style={{ padding: 12, fontSize: 13, color: "var(--color-text-muted)" }}>No matches.</div>
              ) : (
                variants.map((v) => (
                  <div key={v.id} className={styles.variantRow} onClick={() => addVariant(v)}>
                    <strong>{v.product.name}</strong>
                    <span className={styles.muted} style={{ marginLeft: 8 }}>
                      {v.sku}
                      {v.colour ? ` · ${v.colour}` : ""}
                      {v.size ? ` · ${v.size}` : ""}
                      {` · ${v.baseUnit}`}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {lines.map((l, i) => (
            <div key={i} className={styles.line}>
              <div className={styles.lineHeader}>
                <div>
                  <strong>{l.productName}</strong>
                  <span className={styles.muted} style={{ marginLeft: 8 }}>{l.sku} · {l.baseUnit}</span>
                </div>
                <button type="button" className={styles.dangerBtn} onClick={() => removeLine(i)}>Remove</button>
              </div>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <label className={styles.label}>Quantity</label>
                  <input className={styles.input} type="number" step="0.001" min="0"
                    value={l.orderedQty} onChange={(e) => updateLine(i, { orderedQty: e.target.value })} />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>Unit cost (₦)</label>
                  <input className={styles.input} type="number" step="0.01" min="0"
                    value={l.unitCost} onChange={(e) => updateLine(i, { unitCost: e.target.value })} />
                </div>
              </div>
              <div style={{ textAlign: "right", fontSize: 13, color: "var(--color-text-muted)" }}>
                Line total: {formatNaira((Number(l.orderedQty) || 0) * (Number(l.unitCost) || 0))}
              </div>
            </div>
          ))}

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12, fontSize: 15 }}>
            <span>Order total</span>
            <strong>{formatNaira(total)}</strong>
          </div>
        </div>

        <div className={styles.actions}>
          <Link href="/purchases" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Saving…" : "Create purchase order"}
          </button>
        </div>
      </form>
    </div>
  );
}
