"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./products.module.css";

type Option = { id: string; name: string };

type ProductRow = {
  id: string;
  name: string;
  status: string;
  category: { id: string; name: string } | null;
  brand: { id: string; name: string } | null;
  variants: { id: string; sku: string; colour: string | null; size: string | null; baseUnit: string }[];
};

export default function ProductsClient({
  categories,
  brands,
  canManage,
}: {
  categories: Option[];
  brands: Option[];
  canManage: boolean;
}) {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categoryId) params.set("categoryId", categoryId);
    if (brandId) params.set("brandId", brandId);
    if (status) params.set("status", status);
    const res = await fetch(`/api/products?${params.toString()}`);
    const json = await res.json();
    setProducts(json.data || []);
    setLoading(false);
  }

  // initial + filter changes (debounced for search)
  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, categoryId, brandId, status]);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Products</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${products.length} product${products.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canManage && (
          <Link href="/admin/products/new" className={styles.primaryBtn}>+ New product</Link>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by name or SKU…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className={styles.select} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
        <select className={styles.select} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
          <option value="">All brands</option>
          {brands.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
        </select>
        <select className={styles.select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="discontinued">Discontinued</option>
        </select>
      </div>

      {products.length === 0 && !loading ? (
        <div className={styles.emptyState}>
          No products found. {canManage && <>Click <strong>+ New product</strong> to add one.</>}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Category</th>
              <th>Brand</th>
              <th>Variants</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/admin/products/${p.id}`} className={styles.link}>{p.name}</Link>
                </td>
                <td>{p.category?.name || <span className={styles.muted}>—</span>}</td>
                <td>{p.brand?.name || <span className={styles.muted}>—</span>}</td>
                <td>
                  <span className={styles.badgeInfo + " " + styles.badge}>
                    {p.variants.length}
                  </span>
                  <span className={styles.muted} style={{ marginLeft: 8 }}>
                    {p.variants.slice(0, 2).map((v) => v.sku).join(", ")}
                    {p.variants.length > 2 ? "…" : ""}
                  </span>
                </td>
                <td>
                  <span className={`${styles.badge} ${p.status === "active" ? styles.badgeActive : styles.badgeDisc}`}>
                    {p.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
