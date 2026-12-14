"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "../../public.module.css";
import { formatNaira } from "@/lib/utils";

type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  design: string | null;
  size: string | null;
  baseUnit: string;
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

export default function PublicDetailClient({
  businessName,
  token,
  branchId,
  branchName,
  product,
}: {
  businessName: string;
  token: string;
  branchId: string | null;
  branchName: string | null;
  product: Product;
}) {
  const [lightbox, setLightbox] = useState<string | null>(null);

  const images = product.variants
    .map((v) => v.imageUrl)
    .filter((u): u is string => !!u && u.trim() !== "");

  function variantAttrs(v: Variant): string {
    return [v.colour, v.design, v.size].filter(Boolean).join(" · ") || "—";
  }

  function imageFileName(v: Variant): string {
    const safe = `${product.name}-${v.sku}`.replace(/[^a-zA-Z0-9-]/g, "-");
    const ext = v.imageUrl?.match(/\.(jpg|jpeg|png|webp|gif)/i)?.[0] ?? ".jpg";
    return `${safe}${ext}`;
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
        <Link
          href={`/showroom/${token}${branchId ? `?branch=${branchId}` : ""}`}
          className={styles.backLink}
        >
          ← Back to catalogue
        </Link>

        {branchName && (
          <div
            style={{
              background: "#EFF6FF",
              color: "#1E40AF",
              padding: "10px 14px",
              borderRadius: 8,
              fontSize: 13,
              marginBottom: "var(--space-4)",
              border: "1px solid #BFDBFE",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <span>
              Showing availability at <strong>{branchName}</strong>
            </span>
            <Link
              href={`/showroom/${token}`}
              style={{ color: "inherit", textDecoration: "underline", fontSize: 12 }}
            >
              View all branches
            </Link>
          </div>
        )}

        <div className={styles.detailHeader}>
          <div>
            {product.brandName && (
              <div className={styles.detailBrand}>{product.brandName}</div>
            )}
            <h1 className={styles.detailTitle}>{product.name}</h1>
            <div className={styles.detailMeta}>
              {product.categoryName && <span>{product.categoryName}</span>}
              {product.categoryName && product.variants.length > 0 && " · "}
              <span>
                {product.variants.length} variant
                {product.variants.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>
          <button
            className={styles.printBtn}
            onClick={() => window.print()}
          >
            🖨️ Print / Save as PDF
          </button>
        </div>

        {images.length > 0 && (
          <div style={{ marginBottom: "var(--space-6)" }}>
            <h2 className={styles.sectionTitle}>Gallery</h2>
            <div className={styles.gallery}>
              {images.map((img, idx) => (
                <div
                  key={idx}
                  className={styles.galleryItem}
                  onClick={() => setLightbox(img)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt={`${product.name} ${idx + 1}`} />
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <h2 className={styles.sectionTitle}>Available variants</h2>
          {product.variants.length === 0 ? (
            <div className={styles.emptyState}>No variants available.</div>
          ) : (
            product.variants.map((v) => (
              <div key={v.id} className={styles.variantCard}>
                <div className={styles.variantThumb}>
                  {v.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.imageUrl} alt={v.sku} />
                  ) : (
                    "🏺"
                  )}
                </div>
                <div className={styles.variantInfo}>
                  <div className={styles.variantSku}>{v.sku}</div>
                  <div className={styles.variantAttrs}>
                    {variantAttrs(v)} · {v.baseUnit}
                  </div>
                  <div className={styles.variantPrice}>
                    {v.retailPrice ? formatNaira(v.retailPrice) : "—"}
                  </div>
                </div>
                {v.imageUrl && (
                  <a
                    href={v.imageUrl}
                    download={imageFileName(v)}
                    style={{
                      padding: "8px 14px",
                      border: "1px solid var(--color-border)",
                      borderRadius: "var(--radius-md)",
                      fontSize: 13,
                      textDecoration: "none",
                      color: "var(--color-text)",
                      background: "white",
                    }}
                    className={styles.noPrint}
                  >
                    ↓ Image
                  </a>
                )}
              </div>
            ))
          )}
        </div>

        <div
          style={{
            marginTop: "var(--space-6)",
            paddingTop: "var(--space-4)",
            borderTop: "1px solid var(--color-border)",
            fontSize: 11,
            color: "var(--color-text-muted)",
            textAlign: "center",
          }}
        >
          {businessName} · {product.name} · {new Date().toLocaleDateString("en-NG", { dateStyle: "long" })}
        </div>
      </div>

      <footer className={styles.footer}>
        {businessName} · Catalogue powered by ST ANTHONY ERP
      </footer>

      {lightbox && (
        <div className={styles.lightbox} onClick={() => setLightbox(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="" className={styles.lightboxImg} />
          <a
            href={lightbox}
            download
            className={styles.lightboxDownload}
            onClick={(e) => e.stopPropagation()}
          >
            ↓ Download image
          </a>
        </div>
      )}
    </div>
  );
}
