"use client";

import { useEffect, useState } from "react";
import styles from "./inventory.module.css";
import OpeningStockModal from "./opening-stock-modal";
import AdjustmentModal from "./adjustment-modal";
import DamageModal from "./damage-modal";
import { formatStock } from "@/lib/stock-format";

type Location = { id: string; name: string; code: string; type: string };

type Row = {
  id: string;
  location: { id: string; name: string; code: string };
  variant: {
    id: string;
    sku: string;
    colour: string | null;
    size: string | null;
    baseUnit: string;
    piecesPerCarton: number | null;
    reorderLevel: number;
    product: { id: string; name: string };
  };
  onHand: number;
  reserved: number;
  damaged: number;
  available: number;
  low: boolean;
};

export default function InventoryClient({
  locations,
  canAdjust,
}: {
  locations: Location[];
  canAdjust: boolean;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const [openingOpen, setOpeningOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [damageOpen, setDamageOpen] = useState(false);

  const [locationId, setLocationId] = useState("");
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (locationId) params.set("locationId", locationId);
    if (q) params.set("q", q);
    if (lowOnly) params.set("lowOnly", "true");
    const res = await fetch(`/api/inventory?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId, q, lowOnly]);

  function closeAndReload(setter: (v: boolean) => void) {
    return () => {
      setter(false);
      load();
    };
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Stock Levels</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} row${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canAdjust && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className={styles.secondaryBtn} onClick={() => setDamageOpen(true)}>
              Record damage
            </button>
            <button className={styles.secondaryBtn} onClick={() => setAdjustOpen(true)}>
              Manual adjustment
            </button>
            <button className={styles.primaryBtn} onClick={() => setOpeningOpen(true)}>
              + Opening stock
            </button>
          </div>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by product or SKU…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={styles.select}
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
        >
          <option value="">All branches</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
          ))}
        </select>
        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => setLowOnly(e.target.checked)}
          />
          Low stock only
        </label>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>
          No stock records yet.{" "}
          {canAdjust && (
            <>
              Click <strong>+ Opening stock</strong> to load opening balances.
            </>
          )}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Branch</th>
              <th>Product</th>
              <th>SKU</th>
              <th>On hand</th>
              <th>Reserved</th>
              <th>Available</th>
              <th>Reorder</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.location.name}</td>
                <td>
                  {r.variant.product.name}
                  <div className={styles.muted}>
                    {[r.variant.colour, r.variant.size].filter(Boolean).join(" · ") || "—"}
                  </div>
                </td>
                <td><span className={styles.code}>{r.variant.sku}</span></td>
                <td className={`${styles.qty} ${r.onHand === 0 ? styles.qtyZero : r.low ? styles.qtyLow : ""}`}>
                  {formatStock(r.onHand, r.variant.piecesPerCarton, r.variant.baseUnit)}
                </td>
                <td className={styles.muted}>
                  {r.reserved === 0 ? "0" : formatStock(r.reserved, r.variant.piecesPerCarton, r.variant.baseUnit)}
                </td>
                <td className={styles.qty}>
                  {formatStock(r.available, r.variant.piecesPerCarton, r.variant.baseUnit)}
                </td>
                <td className={styles.muted}>
                  {r.variant.reorderLevel}
                  {r.variant.piecesPerCarton != null ? ` ${r.variant.baseUnit}s` : ""}
                </td>
                <td>
                  {r.onHand === 0 ? (
                    <span className={`${styles.badge} ${styles.badgeOut}`}>out</span>
                  ) : r.low ? (
                    <span className={`${styles.badge} ${styles.badgeLow}`}>low</span>
                  ) : (
                    <span className={`${styles.badge} ${styles.badgeOk}`}>ok</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {openingOpen && (
        <OpeningStockModal
          locations={locations}
          onClose={() => setOpeningOpen(false)}
          onSaved={closeAndReload(setOpeningOpen)}
        />
      )}

      {adjustOpen && (
        <AdjustmentModal
          locations={locations}
          onClose={() => setAdjustOpen(false)}
          onSaved={closeAndReload(setAdjustOpen)}
        />
      )}

      {damageOpen && (
        <DamageModal
          locations={locations}
          onClose={() => setDamageOpen(false)}
          onSaved={closeAndReload(setDamageOpen)}
        />
      )}
    </div>
  );
}
