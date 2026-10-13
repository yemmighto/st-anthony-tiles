"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./supplier-returns.module.css";
import { formatNaira } from "@/lib/utils";

type Row = {
  id: string;
  reference: string;
  status: string;
  reason: string;
  totalCredit: number;
  appliedToReceipt: number;
  creditNoteAmount: number;
  supplier: { id: string; name: string };
  goodsReceipt: { id: string; receiptNumber: string };
  location: { id: string; name: string; code: string };
  createdBy: string;
  linesCount: number;
  createdAt: string;
  completedAt: string | null;
};

export default function SupplierReturnsClient({
  canCreate,
}: {
  canCreate: boolean;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    const res = await fetch(`/api/supplier-returns?${params.toString()}`);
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
          <h1 className={styles.title}>Supplier returns</h1>
          <p className={styles.subtitle}>
            {loading
              ? "Loading…"
              : `${rows.length} return${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/supplier-returns/new" className={styles.primaryBtn}>
            + New supplier return
          </Link>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by reference, supplier, receipt or reason…"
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
        <div className={styles.emptyState}>
          No supplier returns yet.
          {canCreate && (
            <>
              {" "}
              Click <strong>+ New supplier return</strong> to start one.
            </>
          )}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Supplier</th>
              <th>Receipt</th>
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
                  <Link
                    href={`/supplier-returns/${r.id}`}
                    className={styles.link}
                  >
                    {r.reference}
                  </Link>
                </td>
                <td>{r.supplier.name}</td>
                <td>
                  <Link
                    href={`/purchases/${r.goodsReceipt.id}/receipts/${r.goodsReceipt.id}`}
                    className={styles.link}
                  >
                    {r.goodsReceipt.receiptNumber}
                  </Link>
                </td>
                <td>{r.location.name}</td>
                <td className={styles.muted}>{r.reason}</td>
                <td className={styles.num}>{formatNaira(r.totalCredit)}</td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(r.status)}`}>
                    {r.status}
                  </span>
                </td>
                <td className={styles.muted}>
                  {new Date(r.createdAt).toLocaleDateString("en-NG", {
                    dateStyle: "medium",
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
