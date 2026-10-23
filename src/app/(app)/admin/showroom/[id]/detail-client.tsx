"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "../showroom.module.css";
import { formatNaira } from "@/lib/utils";

type Variant = {
  id: string;
  sku: string;
  colour: string | null;
  design: string | null;
  size: string | null;
  baseUnit: string;
  retailPrice: number | null;
  wholesalePrice: number | null;
  imageUrl: string | null;
};

type Product = {
  id: string;
  name: string;
  categoryName: string | null;
  brandName: string | null;
  variants: Variant[];
};

export default function DetailClient({
  businessName,
  product,
}: {
  businessName: string;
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
    <div className={styles.page}>
      <div className={styles.detailHeader}>
        <div>
          <Link
            href="/admin/showroom"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Back to showroom
          </Link>
          <div style={{ marginTop: 12 }}>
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
        </div>
        <div style={{ display: "flex", gap: 8 }} className={styles.noPrint}>
          <button
            className={styles.secondaryBtn}
            onClick={() => window.print()}
          >
            🖨️ Print / Save as PDF
          </button>
        </div>
      </div>

      {images.length > 0 && (
        <div style={{ marginBottom: "var(--space-5)" }}>
          <h2
            style={{
              fontSize: 13,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "var(--color-text-muted)",
              margin: "0 0 var(--space-3) 0",
            }}
          >
            Gallery
          </h2>
          <div className={styles.gallery}>
            {images.map((img, idx) => (
              <div
                key={idx}
                className={styles.galleryItem}
                onClick={() => setLightbox(img)}
                style={{ cursor: "zoom-in" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt={`${product.name} ${idx + 1}`} />
                <a
                  href={img}
                  download
                  className={styles.downloadLink}
                  onClick={(e) => e.stopPropagation()}
                >
                  ↓ Download
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h2
          style={{
            fontSize: 13,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "var(--color-text-muted)",
            margin: "0 0 var(--space-3) 0",
          }}
        >
          Variants
        </h2>

        {product.variants.length === 0 ? (
          <div className={styles.emptyState}>
            No active variants for this product.
          </div>
        ) : (
          product.variants.map((v) => (
            <div key={v.id} className={styles.variantCard}>
              <div className={styles.variantThumb}>
                {v.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.imageUrl} alt={v.sku} />
                ) : (
                  "��"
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
                {v.wholesalePrice != null && (
                  <div className={styles.muted} style={{ fontSize: 12, marginTop: 4 }}>
                    Wholesale: {formatNaira(v.wholesalePrice)}
                  </div>
                )}
              </div>
              {v.imageUrl && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                  }}
                  className={styles.noPrint}
                >
                  <a
                    href={v.imageUrl}
                    download={imageFileName(v)}
                    className={styles.secondaryBtn}
                    style={{ fontSize: 12, padding: "6px 12px" }}
                  >
                    ↓ Image
                  </a>
                </div>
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
        {businessName} · {product.name} · Printed {new Date().toLocaleDateString("en-NG", { dateStyle: "long" })}
      </div>

      {lightbox && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.85)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 200,
            padding: 20,
            cursor: "zoom-out",
          }}
          onClick={() => setLightbox(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox}
            alt=""
            style={{
              maxWidth: "95vw",
              maxHeight: "95vh",
              objectFit: "contain",
              borderRadius: 8,
            }}
          />
          <a
            href={lightbox}
            download
            style={{
              position: "absolute",
              bottom: 24,
              right: 24,
              background: "white",
              color: "var(--color-text)",
              padding: "10px 20px",
              borderRadius: 8,
              textDecoration: "none",
              fontSize: 14,
              fontWeight: 500,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            ↓ Download image
          </a>
        </div>
      )}
    </div>
  );
}
