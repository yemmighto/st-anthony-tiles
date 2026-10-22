"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../../trips/trips.module.css";
import { formatNaira } from "@/lib/utils";
import ExpenseModal from "../../expense-modal";

type Truck = {
  id: string;
  serialCode: string;
  plateNumber: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  capacityTons: number | null;
  status: string;
  notes: string | null;
  tripCount: number;
};

type Stats = {
  totalTrips: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  totalExpenses: number;
};

type TripRow = {
  id: string;
  tripNumber: string;
  tripDate: string;
  status: string;
  driver: { id: string; name: string };
  origin: string;
  destination: string;
  customerCharge: number;
  grossProfit: number;
  balanceDue: number;
};

type ExpenseRow = {
  id: string;
  type: string;
  description: string;
  amount: number;
  expenseDate: string;
  notes: string | null;
  trip: { id: string; tripNumber: string } | null;
};

export default function TruckDetailClient({
  canManage,
  canRecordExpense,
  truck,
  stats,
  trips,
  expenses,
}: {
  canManage: boolean;
  canRecordExpense: boolean;
  truck: Truck;
  stats: Stats;
  trips: TripRow[];
  expenses: ExpenseRow[];
}) {
  const router = useRouter();
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);

  function statusBadgeClass(status: string) {
    if (status === "active") return `${styles.badge} ${styles.badgeActive}`;
    if (status === "maintenance") return `${styles.badge} ${styles.badgeMaintenance}`;
    return `${styles.badge} ${styles.badgeInactive}`;
  }

  function tripStatusBadge(status: string) {
    if (status === "completed") return `${styles.badge} ${styles.badgeCompleted}`;
    if (status === "planned") return `${styles.badge} ${styles.badgePlanned}`;
    if (status === "in_progress") return `${styles.badge} ${styles.badgeProgress}`;
    if (status === "paid") return `${styles.badge} ${styles.badgePaid}`;
    return styles.badge;
  }

  function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium" });
  }

  async function handleExpenseDelete(id: string) {
    if (!confirm("Delete this expense? This cannot be undone.")) return;
    const res = await fetch(`/api/trip-expenses/${id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      alert(json?.error?.message || "Failed to delete");
      return;
    }
    router.refresh();
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <Link
            href="/admin/services/trucks"
            className={styles.secondaryBtn}
            style={{ padding: "4px 10px", fontSize: 12 }}
          >
            ← Back
          </Link>
          <h1 className={styles.title} style={{ marginTop: 12 }}>
            {truck.serialCode}{" "}
            <span
              className={statusBadgeClass(truck.status)}
              style={{ marginLeft: 8, verticalAlign: "middle" }}
            >
              {truck.status}
            </span>
          </h1>
          <p className={styles.subtitle}>
            {[truck.make, truck.model, truck.year].filter(Boolean).join(" · ") || "No model info"}
            {truck.plateNumber ? ` · ${truck.plateNumber}` : ""}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {canManage && (
            <Link
              href="/admin/services/trucks"
              className={styles.secondaryBtn}
            >
              Edit truck
            </Link>
          )}
          {canRecordExpense && (
            <button
              className={styles.primaryBtn}
              onClick={() => setExpenseModalOpen(true)}
            >
              + Record expense
            </button>
          )}
        </div>
      </div>

      {/* KPI strip */}
      <div className={styles.card}>
        <div className={styles.kpis}>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Total trips</div>
            <div className={styles.kpiValue}>{stats.totalTrips}</div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Total revenue</div>
            <div className={styles.kpiValue}>{formatNaira(stats.totalRevenue)}</div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Total profit</div>
            <div
              className={`${styles.kpiValue} ${
                stats.totalProfit >= 0 ? styles.profitPos : styles.profitNeg
              }`}
            >
              {formatNaira(stats.totalProfit)}
            </div>
          </div>
          <div className={styles.kpi}>
            <div className={styles.kpiLabel}>Total expenses</div>
            <div className={`${styles.kpiValue} ${styles.profitNeg}`}>
              {formatNaira(stats.totalExpenses)}
            </div>
          </div>
        </div>
      </div>

      {/* Truck info */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Truck details</h2>
        </div>
        <div className={styles.grid3}>
          <div>
            <div className={styles.kpiLabel}>Serial code</div>
            <div>
              <span className={styles.code}>{truck.serialCode}</span>
            </div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Plate number</div>
            <div>{truck.plateNumber || "—"}</div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Make / Model</div>
            <div>{[truck.make, truck.model].filter(Boolean).join(" ") || "—"}</div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Year</div>
            <div>{truck.year ?? "—"}</div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Capacity</div>
            <div>{truck.capacityTons ? `${truck.capacityTons} tons` : "—"}</div>
          </div>
          <div>
            <div className={styles.kpiLabel}>Status</div>
            <div>
              <span className={statusBadgeClass(truck.status)}>{truck.status}</span>
            </div>
          </div>
        </div>
        {truck.notes && (
          <div
            style={{
              marginTop: 16,
              paddingTop: 16,
              borderTop: "1px solid var(--color-border)",
            }}
          >
            <div className={styles.kpiLabel}>Notes</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{truck.notes}</div>
          </div>
        )}
      </div>

      {/* Recent trips */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Recent trips ({trips.length})</h2>
          <Link href="/admin/services/trips" className={styles.secondaryBtn}>
            View all
          </Link>
        </div>
        {trips.length === 0 ? (
          <div className={styles.muted}>No trips recorded for this truck yet.</div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Trip #</th>
                <th>Date</th>
                <th>Route</th>
                <th>Driver</th>
                <th className={styles.num}>Revenue</th>
                <th className={styles.num}>Profit</th>
                <th className={styles.num}>Balance</th>
                <th>Status</th>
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
                  <td>{t.driver.name}</td>
                  <td className={styles.num}>{formatNaira(t.customerCharge)}</td>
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
                    <span className={tripStatusBadge(t.status)}>{t.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Expenses */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}>Expenses ({expenses.length})</h2>
          {canRecordExpense && (
            <button
              className={styles.secondaryBtn}
              onClick={() => setExpenseModalOpen(true)}
            >
              + Add expense
            </button>
          )}
        </div>
        {expenses.length === 0 ? (
          <div className={styles.muted}>
            No expenses recorded for this truck yet.
            {canRecordExpense && " Click “+ Add expense” to record tyres, services, or repairs."}
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Description</th>
                <th>Linked trip</th>
                <th className={styles.num}>Amount</th>
                <th style={{ width: 60 }}></th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td className={styles.muted}>{fmtDate(e.expenseDate)}</td>
                  <td style={{ textTransform: "capitalize" }}>{e.type}</td>
                  <td>{e.description}</td>
                  <td>
                    {e.trip ? (
                      <Link
                        href={`/admin/services/trips/${e.trip.id}`}
                        className={styles.link}
                      >
                        {e.trip.tripNumber}
                      </Link>
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </td>
                  <td className={styles.num}>{formatNaira(e.amount)}</td>
                  <td className={styles.num}>
                    {canRecordExpense && (
                      <button
                        className={styles.iconBtn}
                        onClick={() => handleExpenseDelete(e.id)}
                        title="Delete"
                      >
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {expenseModalOpen && (
        <ExpenseModal
          truckId={truck.id}
          trips={trips.map((t) => ({
            id: t.id,
            tripNumber: t.tripNumber,
            tripDate: t.tripDate,
            origin: t.origin,
            destination: t.destination,
          }))}
          onClose={() => setExpenseModalOpen(false)}
          onSaved={() => {
            setExpenseModalOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
