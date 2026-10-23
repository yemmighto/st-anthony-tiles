"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./showroom.module.css";
import { formatNaira } from "@/lib/utils";

type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  design: string | null;
  size: string | null;
  retailPrice: number | null;
  imageUrl: string | null;
};

type Product = {
  id: string;
  name: string;
  categoryName: string | null;
  brandName: string | null;
  variants: Variant[];
};

export default function ShowroomClient({
  businessName,
  showroomToken,
  canManage,
  products,
  categories,
  brands,
}: {
  businessName: string;
  showroomToken: string | null;
  canManage: boolean;
  products: Product[];
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [currentToken, setCurrentToken] = useState(showroomToken);
  const [regenerating, setRegenerating] = useState(false);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter && p.categoryName !== categoryFilter) return false;
      if (brandFilter && p.brandName !== brandFilter) return false;
      if (!q) return true;
      const s = q.toLowerCase();
      return (
        p.name.toLowerCase().includes(s) ||
        (p.brandName ?? "").toLowerCase().includes(s) ||
        (p.categoryName ?? "").toLowerCase().includes(s) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(s))
      );
    });
  }, [products, q, categoryFilter, brandFilter]);

  const publicUrl =
    currentToken && typeof window !== "undefined"
      ? `${window.location.origin}/showroom/${currentToken}`
      : null;

  async function regenerateToken() {
    if (
      currentToken &&
      !confirm("Regenerate the share link? The current link will stop working immediately.")
    )
      return;

    setRegenerating(true);
    try {
      const res = await fetch("/api/showroom/token", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        alert(json?.error?.message || "Failed to generate link");
        return;
      }
      setCurrentToken(json.data.token);
      router.refresh();
    } finally {
      setRegenerating(false);
    }
  }

  async function copyUrl() {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      alert("Link copied to clipboard");
    } catch {
      alert("Copy failed — select the URL and copy manually");
    }
  }

  function productImage(p: Product): string | null {
    const withImg = p.variants.find((v) => v.imageUrl && v.imageUrl.trim() !== "");
    return withImg?.imageUrl ?? null;
  }

  function priceRange(p: Product): string {
    const prices = p.variants
      .map((v) => v.retailPrice)
      .filter((v): v is number => v != null && v > 0);
    if (prices.length === 0) return "—";
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    if (min === max) return formatNaira(min);
    return `${formatNaira(min)} – ${formatNaira(max)}`;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Showroom</h1>
          <p className={styles.subtitle}>
            {businessName} · {filtered.length} of {products.length} products
          </p>
        </div>
        {canManage && (
          <button
            className={styles.secondaryBtn}
            onClick={() => setShareOpen(true)}
          >
            🔗 Share with customer
          </button>
        )}
      </div>

      {shareOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(16, 24, 40, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 100,
            padding: 16,
          }}
          onClick={(e) => e.target === e.currentTarget && setShareOpen(false)}
        >
          <div
            style={{
              background: "white",
              borderRadius: 12,
              padding: 24,
              maxWidth: 540,
              width: "100%",
            }}
          >
            <h2 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 600 }}>
              Share showroom with customer
            </h2>
            <p
              style={{
                fontSize: 13,
                color: "var(--color-text-muted)",
                marginTop: 0,
                marginBottom: 16,
                lineHeight: 1.5,
              }}
            >
              Customers can browse all your products on this link without logging in.
              Retail prices are shown. Cost and wholesale prices are never exposed.
            </p>

            {currentToken ? (
              <>
                <div className={styles.shareBar} style={{ marginBottom: 12 }}>
                  <span className={styles.shareBarLabel}>Link</span>
                  <input
                    className={styles.shareUrl}
                    value={publicUrl ?? ""}
                    readOnly
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                  />
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
                  <button
                    className={styles.secondaryBtn}
                    onClick={regenerateToken}
                    disabled={regenerating}
                  >
                    {regenerating ? "Regenerating…" : "Regenerate link"}
                  </button>
                  <button
                    className={styles.secondaryBtn}
                    onClick={() => window.open(publicUrl ?? "", "_blank")}
                  >
                    Preview
                  </button>
                  <button className={styles.primaryBtn} onClick={copyUrl}>
                    Copy link
                  </button>
                </div>
              </>
            ) : (
              <div
                style={{
                  padding: 16,
                  background: "var(--color-surface-alt)",
                  borderRadius: 8,
                  marginBottom: 16,
                  fontSize: 13,
                  color: "var(--color-text-muted)",
                }}
              >
                No share link generated yet. Click below to create one.
              </div>
            )}

            {!currentToken && (
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  className={styles.primaryBtn}
                  onClick={regenerateToken}
                  disabled={regenerating}
                >
                  {regenerating ? "Generating…" : "Generate share link"}
                </button>
              </div>
            )}

            <div
              style={{
                marginTop: 16,
                paddingTop: 16,
                borderTop: "1px solid var(--color-border)",
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              <button
                className={styles.secondaryBtn}
                onClick={() => setShareOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by name, brand, category, SKU…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={styles.select}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
        >
          <option value="">All brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.name}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyState}>
          {products.length === 0
            ? "No products yet. Add products from /admin/products to see them here."
            : "No products match your filters."}
        </div>
      ) : (
        <div className={styles.grid}>
          {filtered.map((p) => {
            const img = productImage(p);
            return (
              <Link
                key={p.id}
                href={`/admin/showroom/${p.id}`}
                className={styles.card}
              >
                <div className={styles.cardImageWrap}>
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt={p.name} className={styles.cardImage} />
                  ) : (
                    <div className={styles.cardPlaceholder}>🏺</div>
                  )}
                  {p.variants.length > 1 && (
                    <span className={styles.variantBadge}>
                      {p.variants.length} variants
                    </span>
                  )}
                </div>
                <div className={styles.cardBody}>
                  {p.brandName && (
                    <div className={styles.cardBrand}>{p.brandName}</div>
                  )}
                  <h3 className={styles.cardName}>{p.name}</h3>
                  {p.categoryName && (
                    <div className={styles.cardCategory}>{p.categoryName}</div>
                  )}
                  <div className={styles.cardMeta}>
                    <div className={styles.cardPrice}>{priceRange(p)}</div>
                    <div className={styles.cardVariantCount}>
                      {p.variants.length} variant
                      {p.variants.length === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
