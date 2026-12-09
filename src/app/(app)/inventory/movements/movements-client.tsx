"use client";

import { useEffect, useState } from "react";
import styles from "./movements.module.css";
import { formatStock, formatStockDelta } from "@/lib/stock-format";

const MOVEMENT_TYPES = [
  "opening",
  "purchase_receipt",
  "sale",
  "customer_return",
  "supplier_return",
  "transfer_out",
  "transfer_in",
  "damage",
  "adjustment",
  "reversal",
];

type Location = { id: string; name: string; code: string };

type Movement = {
  id: string;
  createdAt: string;
  movementType: string;
  quantityDelta: number;
  beforeQty: number;
  afterQty: number;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  location: Location;
  variant: {
    sku: string;
    baseUnit: string;
    piecesPerCarton: number | null;
    product: { name: string };
  };
  user: { name: string } | null;
};

export default function MovementsClient({ locations }: { locations: Location[] }) {
  const [rows, setRows] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);

  const [locationId, setLocationId] = useState("");
  const [movementType, setMovementType] = useState("");
  const [q, setQ] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (locationId) params.set("locationId", locationId);
    if (movementType) params.set("movementType", movementType);
    if (q) params.set("q", q);
    const res = await fetch(`/api/inventory/movements?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId, movementType, q]);

  function badgeClass(type: string) {
    if (type === "opening") return styles.badgeOpening;
    if (type === "sale" || type === "customer_return") return styles.badgeSale;
    if (type === "purchase_receipt" || type === "supplier_return") return styles.badgePurchase;
    if (type === "damage") return styles.badgeDamage;
    if (type.startsWith("transfer")) return styles.badgeTransfer;
    return "";
  }

  function fmtDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleString("en-NG", {
      year: "numeric", month: "short", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Stock Ledger</h1>
        <p className={styles.subtitle}>
          {loading ? "Loading…" : `${rows.length} entr${rows.length === 1 ? "y" : "ies"} — append-only, cannot be edited`}
        </p>
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by product or SKU…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className={styles.select} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">All branches</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select className={styles.select} value={movementType} onChange={(e) => setMovementType(e.target.value)}>
          <option value="">All types</option>
          {MOVEMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No movements recorded yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Branch</th>
              <th>Product</th>
              <th style={{ textAlign: "right" }}>Change</th>
              <th style={{ textAlign: "right" }}>Before</th>
              <th style={{ textAlign: "right" }}>After</th>
              <th>User</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td className={styles.muted}>{fmtDate(m.createdAt)}</td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(m.movementType)}`}>
                    {m.movementType}
                  </span>
                </td>
                <td>{m.location.name}</td>
                <td>
                  {m.variant.product.name}
                  <div className={styles.muted}>
                    <span className={styles.code}>{m.variant.sku}</span>
                    {" · "}{m.variant.baseUnit}
                  </div>
                </td>
                <td className={`${styles.num} ${m.quantityDelta >= 0 ? styles.positive : styles.negative}`} style={{ textAlign: "right" }}>
                  {formatStockDelta(m.quantityDelta, m.variant.piecesPerCarton, m.variant.baseUnit)}
                </td>
                <td className={styles.num} style={{ textAlign: "right" }}>
                  {formatStock(m.beforeQty, m.variant.piecesPerCarton, m.variant.baseUnit)}
                </td>
                <td className={styles.num} style={{ textAlign: "right" }}>
                  {formatStock(m.afterQty, m.variant.piecesPerCarton, m.variant.baseUnit)}
                </td>
                <td className={styles.muted}>{m.user?.name || "—"}</td>
                <td className={styles.muted}>{m.notes || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
