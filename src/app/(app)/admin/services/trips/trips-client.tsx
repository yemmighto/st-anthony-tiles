"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "./trips.module.css";
import { formatNaira } from "@/lib/utils";

type TripRow = {
  id: string;
  tripNumber: string;
  tripDate: string;
  status: string;
  truck: { id: string; serialCode: string };
  driver: { id: string; name: string };
  customerName: string | null;
  origin: string;
  destination: string;
  customerCharge: number;
  totalTripCost: number;
  grossProfit: number;
  balanceDue: number;
};

export default function TripsClient({
  canRecord,
  trips,
}: {
  canRecord: boolean;
  trips: TripRow[];
}) {
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const filtered = useMemo(() => {
    return trips.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (!q) return true;
      const s = q.toLowerCase();
      return (
        t.tripNumber.toLowerCase().includes(s) ||
        (t.customerName ?? "").toLowerCase().includes(s) ||
        t.origin.toLowerCase().includes(s) ||
        t.destination.toLowerCase().includes(s) ||
        t.truck.serialCode.toLowerCase().includes(s) ||
        t.driver.name.toLowerCase().includes(s)
      );
    });
  }, [trips, q, statusFilter]);

  // Totals for the filtered set
  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, t) => ({
          revenue: acc.revenue + t.customerCharge,
          cost: acc.cost + t.totalTripCost,
          profit: acc.profit + t.grossProfit,
        }),
        { revenue: 0, cost: 0, profit: 0 }
      ),
    [filtered]
  );

  function statusBadgeClass(status: string) {
    if (status === "completed") return `${styles.badge} ${styles.badgeCompleted}`;
    if (status === "planned") return `${styles.badge} ${styles.badgePlanned}`;
    if (status === "in_progress") return `${styles.badge} ${styles.badgeProgress}`;
    if (status === "paid") return `${styles.badge} ${styles.badgePaid}`;
    return styles.badge;
  }

  function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium" });
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Trips</h1>
          <p className={styles.subtitle}>
            {filtered.length} trip{filtered.length === 1 ? "" : "s"} ·{" "}
            Revenue: <strong>{formatNaira(totals.revenue)}</strong> ·{" "}
            Profit:{" "}
            <strong style={{ color: totals.profit >= 0 ? "var(--color-success-fg)" : "var(--color-danger-fg)" }}>
              {formatNaira(totals.profit)}
            </strong>
          </p>
        </div>
        {canRecord && (
          <Link href="/admin/services/trips/new" className={styles.primaryBtn}>
            + Record trip
          </Link>
        )}
      </div>

      <div className={styles.filters}>
        <input
          className={styles.search}
          placeholder="Search by trip #, customer, route, truck, driver…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className={styles.select}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="planned">Planned</option>
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
          <option value="paid">Paid</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className={styles.emptyState}>
          {trips.length === 0
            ? "No trips recorded yet." + (canRecord ? " Click + Record trip to start." : "")
            : "No trips match your filters."}
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Trip #</th>
              <th>Date</th>
              <th>Route</th>
              <th>Truck / Driver</th>
              <th>Customer</th>
              <th className={styles.num}>Revenue</th>
              <th className={styles.num}>Cost</th>
              <th className={styles.num}>Profit</th>
              <th className={styles.num}>Balance</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((t) => (
              <tr key={t.id}>
                <td>
                  <Link href={`/admin/services/trips/${t.id}`} className={styles.link}>
                    {t.tripNumber}
                  </Link>
                </td>
                <td className={styles.muted}>{fmtDate(t.tripDate)}</td>
                <td>
                  {t.origin} → {t.destination}
                </td>
                <td>
                  <span className={styles.code}>{t.truck.serialCode}</span>
                  <div className={styles.muted}>{t.driver.name}</div>
                </td>
                <td>{t.customerName || "—"}</td>
                <td className={styles.num}>{formatNaira(t.customerCharge)}</td>
                <td className={styles.num}>{formatNaira(t.totalTripCost)}</td>
                <td
                  className={`${styles.num} ${
                    t.grossProfit >= 0 ? styles.profitPos : styles.profitNeg
                  }`}
                >
                  {formatNaira(t.grossProfit)}
                </td>
                <td
                  className={`${styles.num} ${
                    t.balanceDue > 0.001 ? styles.profitNeg : ""
                  }`}
                >
                  {formatNaira(t.balanceDue)}
                </td>
                <td>
                  <span className={statusBadgeClass(t.status)}>{t.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
