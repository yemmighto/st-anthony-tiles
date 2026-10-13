"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./stock-counts.module.css";

type Location = { id: string; name: string; code: string };

type Row = {
  id: string;
  reference: string;
  status: string;
  location: Location;
  createdBy: string;
  approvedBy: string | null;
  linesCount: number;
  createdAt: string;
  submittedAt: string | null;
  approvedAt: string | null;
  rejectReason: string | null;
};

export default function StockCountsClient({
  locations,
  canCreate,
  canApprove,
}: {
  locations: Location[];
  canCreate: boolean;
  canApprove: boolean;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [locationId, setLocationId] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (locationId) params.set("locationId", locationId);
    const res = await fetch(`/api/stock-counts?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, locationId]);

  function badgeClass(s: string) {
    if (s === "draft") return styles.badgeDraft;
    if (s === "submitted") return styles.badgeSubmitted;
    if (s === "approved") return styles.badgeApproved;
    return styles.badgeRejected;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Stock counts</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} count${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {canCreate && (
          <Link href="/stock-counts/new" className={styles.primaryBtn}>
            + New stock count
          </Link>
        )}
      </div>

      <div className={styles.filters}>
        <select
          className={styles.select}
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
        >
          <option value="">All branches</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <select
          className={styles.select}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>
          No stock counts yet.
          {canCreate && <> Click <strong>+ New stock count</strong> to start one.</>}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Branch</th>
              <th>Lines</th>
              <th>Created by</th>
              <th>Created</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/stock-counts/${r.id}`} className={styles.link}>
                    {r.reference}
                  </Link>
                </td>
                <td>{r.location.name}</td>
                <td className={styles.num}>{r.linesCount}</td>
                <td className={styles.muted}>{r.createdBy}</td>
                <td className={styles.muted}>
                  {new Date(r.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                </td>
                <td>
                  <span className={`${styles.badge} ${badgeClass(r.status)}`}>
                    {r.status}
                  </span>
                </td>
                <td style={{ textAlign: "right" }}>
                  <Link href={`/stock-counts/${r.id}`} className={styles.link}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
