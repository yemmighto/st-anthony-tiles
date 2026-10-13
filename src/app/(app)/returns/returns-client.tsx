"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./returns.module.css";
import { formatNaira } from "@/lib/utils";

type Row = {
  id: string;
  returnNumber: string;
  status: string;
  reason: string;
  totalCredit: number;
  appliedToSale: number;
  creditedToCustomer: number;
  location: { id: string; name: string; code: string };
  sale: { id: string; invoiceNumber: string };
  customer: { id: string; name: string } | null;
  createdBy: string;
  linesCount: number;
  createdAt: string;
  completedAt: string | null;
};

export default function ReturnsClient({ canCreate }: { canCreate: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    const res = await fetch(`/api/returns?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status]);

  function badgeClass(s: string) {
    if (s === "draft") return styles.badgeDraft;
    if (s === "completed") return styles.badgeCompleted;
    return styles.badgeCancelled;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Returns</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} return${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/returns/new" className={styles.primaryBtn}>
            + New return
          </Link>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by return number, invoice or reason…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={styles.select}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No returns yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Return #</th>
              <th>Invoice</th>
              <th>Customer</th>
              <th>Branch</th>
              <th>Reason</th>
              <th className={styles.num}>Credit</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/returns/${r.id}`} className={styles.link}>
                    {r.returnNumber}
                  </Link>
                </td>
                <td>
                  <Link href={`/sales/${r.sale.id}/receipt`} className={styles.link}>
                    {r.sale.invoiceNumber}
                  </Link>
                </td>
                <td>{r.customer?.name || <span className={styles.muted}>Walk-in</span>}</td>
                <td>{r.location.name}</td>
                <td className={styles.muted}>{r.reason}</td>
                <td className={styles.num}>{formatNaira(r.totalCredit)}</td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(r.status)}`}>
                    {r.status}
                  </span>
                </td>
                <td className={styles.muted}>
                  {new Date(r.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
