"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import styles from "../public.module.css";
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

export default function PublicGridClient({
  businessName,
  token,
  products,
  categories,
  brands,
  locations,
  initialBranchId,
}: {
  businessName: string;
  token: string;
  products: Product[];
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  locations: { id: string; name: string; code: string }[];
  initialBranchId: string | null;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");

  function setBranch(branchId: string) {
    const params = new URLSearchParams();
    if (branchId) params.set("branch", branchId);
    const qs = params.toString();
    router.push(`/showroom/${token}${qs ? `?${qs}` : ""}`);
  }

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter && p.categoryName !== categoryFilter) return false;
      if (brandFilter && p.brandName !== brandFilter) return false;
      if (!q) return true;
      const s = q.toLowerCase();
      return (
        p.name.toLowerCase().includes(s) ||
        (p.brandName ?? "").toLowerCase().includes(s) ||
        (p.categoryName ?? "").toLowerCase().includes(s)
      );
    });
  }, [products, q, categoryFilter, brandFilter]);

  function productImage(p: Product): string | null {
    const withImg = p.variants.find(
      (v) => v.imageUrl && v.imageUrl.trim() !== ""
    );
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
    <div className={styles.wrapper}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div>
            <h1 className={styles.businessName}>{businessName}</h1>
            <p className={styles.businessTagline}>Product catalogue</p>
          </div>
        </div>
      </header>

      <div className={styles.page}>
        <div className={styles.intro}>
          <h2 className={styles.introTitle}>Browse our products</h2>
          <p className={styles.introText}>
            Click any product to see images, variants, and prices. Contact us
            to order.
          </p>
        </div>

        <div className={styles.filters}>
          <select
            className={styles.select}
            value={initialBranchId ?? ""}
            onChange={(e) => setBranch(e.target.value)}
          >
            <option value="">All branches</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.code})
              </option>
            ))}
          </select>
          <input
            className={styles.search}
            placeholder="Search products…"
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
              ? initialBranchId
                ? "No products available at this branch right now."
                : "No products available at the moment."
              : "No products match your filters."}
          </div>
        ) : (
          <div className={styles.grid}>
            {filtered.map((p) => {
              const img = productImage(p);
              return (
                <Link
                  key={p.id}
                  href={`/showroom/${token}/${p.id}${
                    initialBranchId ? `?branch=${initialBranchId}` : ""
                  }`}
                  className={styles.card}
                >
                  <div className={styles.cardImageWrap}>
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={img}
                        alt={p.name}
                        className={styles.cardImage}
                      />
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
                      <div className={styles.cardCategory}>
                        {p.categoryName}
                      </div>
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

      <footer className={styles.footer}>
        {businessName} · Catalogue powered by ST ANTHONY ERP
      </footer>
    </div>
  );
}
