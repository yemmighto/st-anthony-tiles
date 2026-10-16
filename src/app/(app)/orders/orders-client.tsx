"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./orders.module.css";
import { formatNaira } from "@/lib/utils";

type OrderRow = {
  id: string;
  orderNumber: string;
  status: string;
  customer: { id: string; name: string; phone: string | null };
  destinationState: string | null;
  expectedDeliveryDate: string | null;
  sellingSubtotal: number;
  invoiceTotal: number;
  supplierCostTotal: number;
  grossProfit: number;
  cashIn: number;
  cashOut: number;
  linesCount: number;
  purchaseLinksCount: number;
  deliveriesCount: number;
  createdAt: string;
};

const STATUSES = [
  { value: "", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "confirmed", label: "Confirmed" },
  { value: "ordered", label: "Ordered" },
  { value: "delivered", label: "Delivered" },
  { value: "invoiced", label: "Invoiced" },
  { value: "closed", label: "Closed" },
  { value: "cancelled", label: "Cancelled" },
];

const statusClass: Record<string, string> = {
  draft: styles.badgeDraft,
  confirmed: styles.badgeConfirmed,
  ordered: styles.badgeOrdered,
  delivered: styles.badgeDelivered,
  invoiced: styles.badgeInvoiced,
  closed: styles.badgeClosed,
  cancelled: styles.badgeCancelled,
};

export default function OrdersClient({ canCreate }: { canCreate: boolean }) {
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    const res = await fetch(`/api/orders?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status]);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Wholesale Orders</h1>
          <p className={styles.subtitle}>
            {loading
              ? "Loading…"
              : `${rows.length} order${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/orders/new" className={styles.primaryBtn}>
            + New order
          </Link>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by order number or customer…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={styles.select}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>
          No orders yet. {canCreate && "Click + New order to take your first wholesale order."}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Destination</th>
              <th className={styles.num}>Lines</th>
              <th className={styles.num}>Invoice total</th>
              <th className={styles.num}>Gross profit</th>
              <th className={styles.num}>Net cash</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => {
              const netCash = o.cashIn - o.cashOut;
              return (
                <tr key={o.id}>
                  <td>
                    <Link href={`/orders/${o.id}`} className={styles.link}>
                      {o.orderNumber}
                    </Link>
                  </td>
                  <td className={styles.muted}>
                    {new Date(o.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                  </td>
                  <td>{o.customer.name}</td>
                  <td className={styles.muted}>{o.destinationState || "—"}</td>
                  <td className={styles.num}>{o.linesCount}</td>
                  <td className={styles.num}>{formatNaira(o.invoiceTotal)}</td>
                  <td
                    className={`${styles.num} ${
                      o.grossProfit > 0 ? styles.profitGreen : ""
                    }`}
                  >
                    {formatNaira(o.grossProfit)}
                  </td>
                  <td
                    className={`${styles.num} ${
                      netCash < 0 ? styles.debtRed : styles.profitGreen
                    }`}
                  >
                    {formatNaira(netCash)}
                  </td>
                  <td>
                    <span className={`${styles.badge} ${statusClass[o.status] || styles.badgeDraft}`}>
                      {o.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
