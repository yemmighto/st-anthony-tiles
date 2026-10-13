"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./transfers.module.css";

type Transfer = {
  id: string;
  transferNumber: string;
  status: string;
  source: { id: string; name: string; code: string };
  destination: { id: string; name: string; code: string };
  linesCount: number;
  createdAt: string;
  dispatchedAt: string | null;
  receivedAt: string | null;
};

const STATUSES = [
  "draft",
  "approved",
  "dispatched",
  "partially_received",
  "received",
  "cancelled",
  "discrepancy",
];

export default function TransfersClient({ canCreate }: { canCreate: boolean }) {
  const [rows, setRows] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    const res = await fetch(`/api/transfers?${params.toString()}`);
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
    if (s === "dispatched") return styles.badgeDispatched;
    if (s === "partially_received") return styles.badgePartial;
    if (s === "received") return styles.badgeReceived;
    if (s === "discrepancy") return styles.badgeDiscrepancy;
    return styles.badgeCancelled;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Stock transfers</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} transfer${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/transfers/new" className={styles.primaryBtn}>+ New transfer</Link>
        )}
      </div>

      <div className={styles.filters}>
        <select className={styles.select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
          ))}
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No transfers yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Transfer</th>
              <th>From</th>
              <th>To</th>
              <th>Lines</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td><Link href={`/transfers/${t.id}`} className={styles.link}>{t.transferNumber}</Link></td>
                <td>{t.source.name} ({t.source.code})</td>
                <td>{t.destination.name} ({t.destination.code})</td>
                <td>{t.linesCount}</td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(t.status)}`}>
                    {t.status.replace(/_/g, " ")}
                  </span>
                </td>
                <td className={styles.muted}>
                  {new Date(t.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
