"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./shifts.module.css";
import { formatNaira } from "@/lib/utils";

type Location = { id: string; name: string; code: string };
type Shift = {
  id: string;
  shiftNumber: string;
  status: string;
  location: Location;
  cashier: { id: string; name: string };
  openingCash: number;
  expectedClosingCash: number | null;
  actualClosingCash: number | null;
  variance: number | null;
  openedAt: string;
  closedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewAction: string | null;
};

export default function ShiftsClient({
  locations,
  canReview,
}: {
  locations: Location[];
  canReview: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [locationId, setLocationId] = useState("");
  const [status, setStatus] = useState("");

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (locationId) params.set("locationId", locationId);
    if (status) params.set("status", status);
    const res = await fetch(`/api/shifts?${params.toString()}`);
    const json = await res.json();
    setRows(json.data || []);
    setLoading(false);
  }

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId, status]);

  function badgeClass(s: string) {
    if (s === "open") return styles.badgeOpen;
    if (s === "closed") return styles.badgeClosed;
    return styles.badgeReviewed;
  }

  async function review(id: string, action: "approve" | "reject") {
    let notes: string | undefined;
    if (action === "reject") {
      notes = window.prompt("Reason for rejection?") || undefined;
      if (!notes) return;
    }
    const res = await fetch(`/api/shifts/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, notes }),
    });
    if (res.ok) router.refresh();
    else {
      const json = await res.json();
      alert(json?.error?.message || "Failed");
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Cashier shifts</h1>
          <p className={styles.subtitle}>
            {loading ? "Loading…" : `${rows.length} shift${rows.length === 1 ? "" : "s"}`}
          </p>
        </div>
      </div>

      <div className={styles.filters}>
        <select className={styles.select} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">All branches</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select className={styles.select} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
          <option value="reviewed">Reviewed</option>
        </select>
      </div>

      {rows.length === 0 && !loading ? (
        <div className={styles.emptyState}>No shifts recorded yet.</div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Shift</th>
              <th>Cashier</th>
              <th>Branch</th>
              <th>Opened</th>
              <th className={styles.num}>Opening</th>
              <th className={styles.num}>Expected</th>
              <th className={styles.num}>Actual</th>
              <th className={styles.num}>Variance</th>
              <th>Status</th>
              {canReview && <th></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td><Link href={`/shifts/${s.id}`} className={styles.link}>{s.shiftNumber}</Link></td>
                <td>{s.cashier.name}</td>
                <td>{s.location.name}</td>
                <td className={styles.muted}>
                  {new Date(s.openedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}
                </td>
                <td className={styles.num}>{formatNaira(s.openingCash)}</td>
                <td className={styles.num}>{s.expectedClosingCash != null ? formatNaira(s.expectedClosingCash) : "—"}</td>
                <td className={styles.num}>{s.actualClosingCash != null ? formatNaira(s.actualClosingCash) : "—"}</td>
                <td className={`${styles.num} ${s.variance == null ? "" : Math.abs(s.variance) < 0.01 ? "" : s.variance > 0 ? styles.pos : styles.neg}`}>
                  {s.variance != null ? formatNaira(s.variance) : "—"}
                </td>
                <td><span className={`${styles.badge} ${badgeClass(s.status)}`}>{s.status}</span></td>
                {canReview && (
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {s.status === "closed" && (
                      <>
                        <button className={styles.primaryBtn}
                          style={{ padding: "4px 10px", fontSize: 12, marginRight: 6 }}
                          onClick={() => review(s.id, "approve")}>Approve</button>
                        <button className={styles.dangerBtn} onClick={() => review(s.id, "reject")}>Reject</button>
                      </>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
