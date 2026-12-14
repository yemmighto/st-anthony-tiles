"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../reports.module.css";
import { formatNaira } from "@/lib/utils";

type TripRow = {
  id: string;
  tripNumber: string;
  tripDate: string;
  status: string;
  truck: { id: string; serialCode: string };
  driver: { id: string; name: string };
  origin: string;
  destination: string;
  customerCharge: number;
  driverSalary: number;
  dispatchFee: number;
  managerFee: number;
  fuelLitres: number;
  fuelCost: number;
  otherExpenses: number;
  totalTripCost: number;
  grossProfit: number;
  paidAmount: number;
  balanceDue: number;
  relatedOrders: { id: string; orderNumber: string }[];
};

type Totals = Omit<TripRow, "id" | "tripNumber" | "tripDate" | "status" | "truck" | "driver" | "origin" | "destination" | "fuelLitres" | "relatedOrders">;

type Filters = {
  from?: string;
  to?: string;
  truckId?: string;
  driverId?: string;
  status?: string;
  relatedOnly?: string;
};

export default function TripPLClient({
  trips,
  totals,
  trucks,
  drivers,
  initialFilters,
  csvHref,
}: {
  trips: TripRow[];
  totals: Totals;
  trucks: { id: string; serialCode: string }[];
  drivers: { id: string; name: string }[];
  initialFilters: Filters;
  csvHref: string;
}) {
  const router = useRouter();
  const [from, setFrom] = useState(initialFilters.from ?? "");
  const [to, setTo] = useState(initialFilters.to ?? "");
  const [truckId, setTruckId] = useState(initialFilters.truckId ?? "");
  const [driverId, setDriverId] = useState(initialFilters.driverId ?? "");
  const [status, setStatus] = useState(initialFilters.status ?? "");
  const [relatedOnly, setRelatedOnly] = useState(initialFilters.relatedOnly ?? "");

  function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (truckId) params.set("truckId", truckId);
    if (driverId) params.set("driverId", driverId);
    if (status) params.set("status", status);
    if (relatedOnly === "1") params.set("relatedOnly", "1");
    const qs = params.toString();
    router.push(`/admin/services/reports/trip-pl${qs ? "?" + qs : ""}`);
  }

  function resetFilters() {
    setFrom("");
    setTo("");
    setTruckId("");
    setDriverId("");
    setStatus("");
    setRelatedOnly("");
    router.push("/admin/services/reports/trip-pl");
  }

  function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium" });
  }

  function margin(revenue: number, profit: number) {
    if (revenue <= 0) return "—";
    return `${((profit / revenue) * 100).toFixed(1)}%`;
  }

  function statusBadgeClass(s: string) {
    if (s === "completed") return `${styles.badge} ${styles.badgeCompleted}`;
    if (s === "planned") return `${styles.badge} ${styles.badgePlanned}`;
    if (s === "in_progress") return `${styles.badge} ${styles.badgeProgress}`;
    if (s === "paid") return `${styles.badge} ${styles.badgePaid}`;
    return styles.badge;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link
            href="/admin/services/reports"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Reports
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            Trip P&amp;L
          </h1>
          <p className={styles.subtitle}>
            {trips.length} trip{trips.length === 1 ? "" : "s"} · Revenue{" "}
            <strong>{formatNaira(totals.customerCharge)}</strong> · Gross profit{" "}
            <strong
              style={{
                color:
                  totals.grossProfit >= 0
                    ? "var(--color-success-fg)"
                    : "var(--color-danger-fg)",
              }}
            >
              {formatNaira(totals.grossProfit)}
            </strong>
          </p>
        </div>
        <a href={csvHref} className={styles.primaryBtn} download>
          ↓ Export CSV
        </a>
      </div>

      <form onSubmit={applyFilters} className={styles.filters}>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>From</label>
          <input
            type="date"
            className={styles.filterInput}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>To</label>
          <input
            type="date"
            className={styles.filterInput}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Truck</label>
          <select
            className={styles.filterSelect}
            value={truckId}
            onChange={(e) => setTruckId(e.target.value)}
          >
            <option value="">All trucks</option>
            {trucks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.serialCode}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Driver</label>
          <select
            className={styles.filterSelect}
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
          >
            <option value="">All drivers</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>Status</label>
          <select
            className={styles.filterSelect}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="planned">Planned</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="paid">Paid</option>
          </select>
        </div>
        <div className={styles.filterField}>
          <label className={styles.filterLabel}>&nbsp;</label>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              height: 36,
              fontSize: 13,
            }}
          >
            <input
              type="checkbox"
              checked={relatedOnly === "1"}
              onChange={(e) => setRelatedOnly(e.target.checked ? "1" : "")}
            />
            Linked to order
          </label>
        </div>
        <div className={styles.filterActions}>
          <button type="submit" className={styles.primaryBtn}>
            Apply
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={resetFilters}
          >
            Clear
          </button>
        </div>
      </form>

      {trips.length === 0 ? (
        <div className={styles.emptyState}>
          No trips match your filters.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Trip #</th>
                <th>Date</th>
                <th>Route</th>
                <th>Truck</th>
                <th>Driver</th>
                <th>Status</th>
                <th>Linked order</th>
                <th className={styles.num}>Revenue</th>
                <th className={styles.num}>Salary</th>
                <th className={styles.num}>Dispatch</th>
                <th className={styles.num}>Manager</th>
                <th className={styles.num}>Fuel</th>
                <th className={styles.num}>Other</th>
                <th className={styles.num}>Total cost</th>
                <th className={styles.num}>Gross profit</th>
                <th className={styles.num}>Margin</th>
                <th className={styles.num}>Paid</th>
                <th className={styles.num}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link
                      href={`/admin/services/trips/${t.id}`}
                      className={styles.link}
                    >
                      {t.tripNumber}
                    </Link>
                  </td>
                  <td className={styles.muted}>{fmtDate(t.tripDate)}</td>
                  <td>
                    {t.origin} → {t.destination}
                  </td>
                  <td>
                    <span className={styles.code}>{t.truck.serialCode}</span>
                  </td>
                  <td>{t.driver.name}</td>
                  <td>
                    <span className={statusBadgeClass(t.status)}>{t.status}</span>
                  </td>
                  <td>
                    {t.relatedOrders.length === 0 ? (
                      <span className={styles.muted}>—</span>
                    ) : (
                      <>
                        {t.relatedOrders.map((o, i) => (
                          <span key={o.id}>
                            {i > 0 && ", "}
                            <Link
                              href={`/orders/${o.id}`}
                              className={styles.link}
                            >
                              {o.orderNumber}
                            </Link>
                          </span>
                        ))}
                      </>
                    )}
                  </td>
                  <td className={styles.num}>{formatNaira(t.customerCharge)}</td>
                  <td className={styles.num}>{formatNaira(t.driverSalary)}</td>
                  <td className={styles.num}>{formatNaira(t.dispatchFee)}</td>
                  <td className={styles.num}>{formatNaira(t.managerFee)}</td>
                  <td className={styles.num}>{formatNaira(t.fuelCost)}</td>
                  <td className={styles.num}>{formatNaira(t.otherExpenses)}</td>
                  <td className={styles.num}>{formatNaira(t.totalTripCost)}</td>
                  <td
                    className={`${styles.num} ${
                      t.grossProfit >= 0 ? styles.profitPos : styles.profitNeg
                    }`}
                  >
                    {formatNaira(t.grossProfit)}
                  </td>
                  <td className={styles.num}>
                    {margin(t.customerCharge, t.grossProfit)}
                  </td>
                  <td className={styles.num}>{formatNaira(t.paidAmount)}</td>
                  <td
                    className={`${styles.num} ${
                      t.balanceDue > 0.001 ? styles.profitNeg : ""
                    }`}
                  >
                    {formatNaira(t.balanceDue)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={7}>TOTAL ({trips.length} trips)</td>
                <td className={styles.num}>{formatNaira(totals.customerCharge)}</td>
                <td className={styles.num}>{formatNaira(totals.driverSalary)}</td>
                <td className={styles.num}>{formatNaira(totals.dispatchFee)}</td>
                <td className={styles.num}>{formatNaira(totals.managerFee)}</td>
                <td className={styles.num}>{formatNaira(totals.fuelCost)}</td>
                <td className={styles.num}>{formatNaira(totals.otherExpenses)}</td>
                <td className={styles.num}>{formatNaira(totals.totalTripCost)}</td>
                <td
                  className={styles.num}
                  style={{
                    color:
                      totals.grossProfit >= 0
                        ? "var(--color-success-fg)"
                        : "var(--color-danger-fg)",
                  }}
                >
                  {formatNaira(totals.grossProfit)}
                </td>
                <td className={styles.num}>
                  {margin(totals.customerCharge, totals.grossProfit)}
                </td>
                <td className={styles.num}>{formatNaira(totals.paidAmount)}</td>
                <td className={styles.num}>{formatNaira(totals.balanceDue)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
