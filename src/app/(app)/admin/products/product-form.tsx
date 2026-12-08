"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./products.module.css";
import { uploadProductImage } from "@/lib/image-utils";

type Option = { id: string; name: string };

export type VariantState = {
  id?: string;                 // present when editing
  sku: string;
  colour: string;
  design: string;
  size: string;
  baseUnit: string;
  piecesPerCarton: string;
  purchaseCost: string;
  retailPrice: string;
  wholesalePrice: string;
  minPrice: string;
  reorderLevel: string;
  imageUrl: string;
  _deleted?: boolean;          // mark for deletion on save (edit mode)
};

export type ProductInitial = {
  id: string;
  name: string;
  categoryId: string | null;
  brandId: string | null;
  status: "active" | "discontinued";
  variants: {
    id: string;
    sku: string;
    colour: string | null;
    design: string | null;
    size: string | null;
    baseUnit: string;
    piecesPerCarton: number | null;
    purchaseCost: number | null;
    retailPrice: number | null;
    wholesalePrice: number | null;
    minPrice: number | null;
    reorderLevel: number;
    imageUrl: string | null;
  }[];
};

const emptyVariant = (): VariantState => ({
  sku: "",
  colour: "",
  design: "",
  size: "",
  baseUnit: "piece",
  piecesPerCarton: "",
  purchaseCost: "",
  retailPrice: "",
  wholesalePrice: "",
  minPrice: "",
  reorderLevel: "0",
  imageUrl: "",
});

export default function ProductForm({
  mode,
  categories,
  brands,
  initial,
}: {
  mode: "create" | "edit";
  categories: Option[];
  brands: Option[];
  initial?: ProductInitial;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [brandId, setBrandId] = useState(initial?.brandId ?? "");
  const [status, setStatus] = useState<"active" | "discontinued">(initial?.status ?? "active");

  const [variants, setVariants] = useState<VariantState[]>(
    initial
      ? initial.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          colour: v.colour ?? "",
          design: v.design ?? "",
          size: v.size ?? "",
          baseUnit: v.baseUnit,
          piecesPerCarton: v.piecesPerCarton != null ? String(v.piecesPerCarton) : "",
          purchaseCost: v.purchaseCost != null ? String(v.purchaseCost) : "",
          retailPrice: v.retailPrice != null ? String(v.retailPrice) : "",
          wholesalePrice: v.wholesalePrice != null ? String(v.wholesalePrice) : "",
          minPrice: v.minPrice != null ? String(v.minPrice) : "",
          reorderLevel: String(v.reorderLevel ?? 0),
          imageUrl: v.imageUrl ?? "",
        }))
      : [emptyVariant()]
  );

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateVariant(i: number, patch: Partial<VariantState>) {
    setVariants((vs) => vs.map((v, idx) => (idx === i ? { ...v, ...patch } : v)));
  }

  function addVariant() {
    setVariants((vs) => [...vs, emptyVariant()]);
  }

  function removeVariant(i: number) {
    setVariants((vs) =>
      vs.map((v, idx) => (idx === i ? { ...v, _deleted: true } : v))
          .filter((_, idx) => idx !== i || variants.length > 1)
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      if (mode === "create") {
        const payload = {
          name,
          categoryId: categoryId || null,
          brandId: brandId || null,
          status,
          variants: variants.map((v) => ({
            sku: v.sku.trim(),
            colour: v.colour || null,
            design: v.design || null,
            size: v.size || null,
            baseUnit: v.baseUnit || "piece",
            piecesPerCarton:
              v.piecesPerCarton.trim() === ""
                ? null
                : Number(v.piecesPerCarton) || null,
            purchaseCost: v.purchaseCost === "" ? null : Number(v.purchaseCost),
            retailPrice: v.retailPrice === "" ? null : Number(v.retailPrice),
            wholesalePrice: v.wholesalePrice === "" ? null : Number(v.wholesalePrice),
            minPrice: v.minPrice === "" ? null : Number(v.minPrice),
            reorderLevel: Number(v.reorderLevel) || 0,
            imageUrl: v.imageUrl || null,
          })),
        };
        const res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message || "Failed to create product");
        router.push("/admin/products");
        router.refresh();
        return;
      }

      // EDIT mode
      if (!initial) throw new Error("Missing initial product");

      // 1) Update product meta
      const metaRes = await fetch(`/api/products/${initial.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          categoryId: categoryId || null,
          brandId: brandId || null,
          status,
        }),
      });
      if (!metaRes.ok) {
        const j = await metaRes.json();
        throw new Error(j?.error?.message || "Failed to update product");
      }

      // 2) Apply variant changes
      for (const v of variants) {
        if (v._deleted && v.id) {
          await fetch(`/api/product-variants/${v.id}`, { method: "DELETE" });
          continue;
        }
        if (v.id) {
          await fetch(`/api/product-variants/${v.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sku: v.sku.trim(),
              colour: v.colour || null,
              design: v.design || null,
              size: v.size || null,
              baseUnit: v.baseUnit,
              piecesPerCarton:
                v.piecesPerCarton.trim() === ""
                  ? null
                  : Number(v.piecesPerCarton) || null,
              purchaseCost: v.purchaseCost === "" ? null : Number(v.purchaseCost),
              retailPrice: v.retailPrice === "" ? null : Number(v.retailPrice),
              wholesalePrice: v.wholesalePrice === "" ? null : Number(v.wholesalePrice),
              minPrice: v.minPrice === "" ? null : Number(v.minPrice),
              reorderLevel: Number(v.reorderLevel) || 0,
              imageUrl: v.imageUrl || null,
            }),
          });
        } else {
          await fetch("/api/product-variants", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productId: initial.id,
              sku: v.sku.trim(),
              colour: v.colour || null,
              design: v.design || null,
              size: v.size || null,
              baseUnit: v.baseUnit,
              piecesPerCarton:
                v.piecesPerCarton.trim() === ""
                  ? null
                  : Number(v.piecesPerCarton) || null,
              purchaseCost: v.purchaseCost === "" ? null : Number(v.purchaseCost),
              retailPrice: v.retailPrice === "" ? null : Number(v.retailPrice),
              wholesalePrice: v.wholesalePrice === "" ? null : Number(v.wholesalePrice),
              minPrice: v.minPrice === "" ? null : Number(v.minPrice),
              reorderLevel: Number(v.reorderLevel) || 0,
              imageUrl: v.imageUrl || null,
            }),
          });
        }
      }

      router.push("/admin/products");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSaving(false);
    }
  }

  const visibleVariants = variants.filter((v) => !v._deleted);

  return (
    <div className={styles.formPage}>
      <div className={styles.header}>
        <div>
          <Link href="/admin/products" className={styles.secondaryBtn} style={{ padding: "4px 10px", fontSize: 12, marginBottom: 8 }}>← Back</Link>
          <h1 className={styles.title}>{mode === "create" ? "New product" : name || "Edit product"}</h1>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      <form onSubmit={submit}>
        {/* Meta card */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Product details</h2>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Product name</label>
            <input className={styles.input} required value={name} onChange={(e) => setName(e.target.value)} placeholder="Royal White 60×60" />
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label}>Category</label>
              <select className={styles.input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">— None —</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Brand</label>
              <select className={styles.input} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                <option value="">— None —</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Status</label>
            <select className={styles.input} value={status} onChange={(e) => setStatus(e.target.value as "active" | "discontinued")}>
              <option value="active">Active</option>
              <option value="discontinued">Discontinued</option>
            </select>
          </div>
        </div>

        {/* Variants card */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Variants</h2>
            <button type="button" className={styles.secondaryBtn} onClick={addVariant} style={{ padding: "6px 12px", fontSize: 12 }}>
              + Add variant
            </button>
          </div>

          {visibleVariants.length === 0 && (
            <div className={styles.muted}>All variants removed. Add at least one.</div>
          )}

          {variants.map((v, i) => {
            if (v._deleted) return null;
            return (
              <div key={i} className={styles.variant}>
                <div className={styles.variantHeader}>
                  <div className={styles.variantTitle}>Variant #{i + 1}</div>
                  {variants.filter((x) => !x._deleted).length > 1 && (
                    <button type="button" className={styles.dangerBtn} onClick={() => removeVariant(i)}>
                      Remove
                    </button>
                  )}
                </div>

                <div className={styles.field}>
                  <label className={styles.label}>Image</label>
                  <VariantImagePicker
                    value={v.imageUrl}
                    onChange={(url) => updateVariant(i, { imageUrl: url })}
                  />
                </div>

                <div className={styles.grid2}>
                  <div className={styles.field}>
                    <label className={styles.label}>SKU *</label>
                    <input className={styles.input} required value={v.sku} onChange={(e) => updateVariant(i, { sku: e.target.value })} placeholder="RW-60-WHT" />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Base unit</label>
                    <input className={styles.input} value={v.baseUnit} onChange={(e) => updateVariant(i, { baseUnit: e.target.value })} placeholder="carton" />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Pieces per carton</label>
                    <input
                      className={styles.input}
                      type="number"
                      min="1"
                      step="1"
                      value={v.piecesPerCarton}
                      onChange={(e) => updateVariant(i, { piecesPerCarton: e.target.value })}
                      placeholder="e.g. 10 (blank = carton-only)"
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Colour</label>
                    <input className={styles.input} value={v.colour} onChange={(e) => updateVariant(i, { colour: e.target.value })} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Size</label>
                    <input className={styles.input} value={v.size} onChange={(e) => updateVariant(i, { size: e.target.value })} placeholder="60 × 60 cm" />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Design / pattern</label>
                    <input className={styles.input} value={v.design} onChange={(e) => updateVariant(i, { design: e.target.value })} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Reorder level</label>
                    <input className={styles.input} type="number" min="0" value={v.reorderLevel} onChange={(e) => updateVariant(i, { reorderLevel: e.target.value })} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Purchase cost (₦)</label>
                    <input className={styles.input} type="number" step="0.01" min="0" value={v.purchaseCost} onChange={(e) => updateVariant(i, { purchaseCost: e.target.value })} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Retail price (₦)</label>
                    <input className={styles.input} type="number" step="0.01" min="0" value={v.retailPrice} onChange={(e) => updateVariant(i, { retailPrice: e.target.value })} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Wholesale price (₦)</label>
                    <input className={styles.input} type="number" step="0.01" min="0" value={v.wholesalePrice} onChange={(e) => updateVariant(i, { wholesalePrice: e.target.value })} />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.label}>Minimum price (₦)</label>
                    <input className={styles.input} type="number" step="0.01" min="0" value={v.minPrice} onChange={(e) => updateVariant(i, { minPrice: e.target.value })} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className={styles.actions}>
          <Link href="/admin/products" className={styles.secondaryBtn}>Cancel</Link>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Saving…" : mode === "create" ? "Create product" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─────────────────────────────────────────────────
// Variant image picker
// ─────────────────────────────────────────────────
function VariantImagePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string>(value);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    setPreview(URL.createObjectURL(file));
    try {
      const url = await uploadProductImage(file);
      onChange(url);
      setPreview(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setPreview(value);
    } finally {
      setUploading(false);
    }
  }

  function clear() {
    onChange("");
    setPreview("");
  }

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
      <div
        style={{
          width: 80,
          height: 80,
          borderRadius: 8,
          border: "1px solid var(--color-border)",
          background: "var(--color-surface-alt)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          flexShrink: 0,
        }}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Product"
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <span style={{ fontSize: 11, color: "var(--color-text-muted)" }}>No image</span>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <label
            style={{
              display: "inline-block",
              padding: "6px 12px",
              fontSize: 12,
              fontWeight: 500,
              border: "1px solid var(--color-border)",
              borderRadius: 6,
              cursor: uploading ? "not-allowed" : "pointer",
              background: "white",
              opacity: uploading ? 0.6 : 1,
            }}
          >
            {uploading ? "Uploading…" : preview ? "Change" : "Upload"}
            <input
              type="file"
              accept="image/*"
              onChange={handleFile}
              disabled={uploading}
              style={{ display: "none" }}
            />
          </label>
          {preview && !uploading && (
            <button
              type="button"
              onClick={clear}
              style={{
                padding: "6px 12px",
                fontSize: 12,
                color: "var(--color-danger-fg)",
                border: "1px solid var(--color-border)",
                borderRadius: 6,
                cursor: "pointer",
                background: "white",
              }}
            >
              Remove
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "var(--color-text-muted)", marginTop: 6 }}>
          JPEG or PNG. Auto-resized to 800px max. Recommended: square 800×800.
        </div>
        {error && (
          <div style={{ fontSize: 11, color: "var(--color-danger-fg)", marginTop: 4 }}>
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
