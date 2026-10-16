"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./purchases.module.css";

type PO = {
  id: string;
  orderNumber: string;
  status: string;
  supplier: { id: string; name: string };
  destination: { id: string; name: string } | null;
  shippingState: string | null;
  shippingAddress: string | null;
  linesCount: number;
  receiptsCount: number;
  createdAt: string;
};

const STATUSES = ["draft", "approved", "partially_received", "received", "cancelled"];

export default function PurchasesClient({ canCreate }: { canCreate: boolean }) {
  const [rows, setRows] = useState<PO[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    const res = await fetch(`/api/purchase-orders?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  function badgeClass(s: string) {
    if (s === "draft") return styles.badgeDraft;
    if (s === "approved") return styles.badgeApproved;
    if (s === "partially_received") return styles.badgePartial;
    if (s === "received") return styles.badgeReceived;
    return styles.badgeCancelled;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Purchase orders</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} order${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/purchases/new" className={styles.primaryBtn}>+ New purchase order</Link>
        )}
      </div>

      <div className={styles.filters}>
        <select className={styles.select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace("_", " ")}</option>
          ))}
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No purchase orders yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>PO</th>
              <th>Supplier</th>
              <th>Destination</th>
              <th>Lines</th>
              <th>Receipts</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((po) => (
              <tr key={po.id}>
                <td><Link href={`/purchases/${po.id}`} className={styles.link}>{po.orderNumber}</Link></td>
                <td>{po.supplier.name}</td>
                <td>
                  {po.destination
                    ? po.destination.name
                    : [po.shippingState, po.shippingAddress].filter(Boolean).join(" · ") || "—"}
                </td>
                <td>{po.linesCount}</td>
                <td>{po.receiptsCount}</td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(po.status)}`}>
                    {po.status.replace("_", " ")}
                  </span>
                </td>
                <td className={styles.muted}>
                  {new Date(po.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
